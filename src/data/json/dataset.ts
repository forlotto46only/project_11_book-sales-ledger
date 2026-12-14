/**
 * JSON 가상 데이터 읽기와 검증.
 * 파일은 { schemaVersion, items } 봉투 형태다 (docs/data-model.md 4장).
 */
import { ValidationError } from '../../domain/errors'
import { isValidIsbn13 } from '../../domain/isbn'
import type { Book, Partner, Voucher } from '../../domain/types'
import { findAmountMismatches } from '../../domain/voucherValidation'

export const CURRENT_SCHEMA_VERSION = 1

export interface Dataset {
  books: Book[]
  partners: Partner[]
  vouchers: Voucher[]
}

/**
 * 이전 schemaVersion을 다음 버전으로 바꾸는 함수 목록.
 * 예: 버전 2가 생기면 { 1: (items) => items.map(...) } 를 추가한다.
 */
const MIGRATIONS: Record<number, (items: unknown[]) => unknown[]> = {}

/** 봉투를 확인하고, 필요하면 현재 버전으로 변환해 items를 돌려준다 */
export function readEnvelope<T>(raw: unknown, name: string): T[] {
  if (typeof raw !== 'object' || raw === null || !('schemaVersion' in raw) || !('items' in raw)) {
    throw new Error(`${name}: { schemaVersion, items } 형식이 아닙니다`)
  }
  let version = raw.schemaVersion
  if (typeof version !== 'number' || !Array.isArray(raw.items)) {
    throw new Error(`${name}: schemaVersion은 숫자, items는 배열이어야 합니다`)
  }
  let items: unknown[] = raw.items
  while (version < CURRENT_SCHEMA_VERSION) {
    const migrate = MIGRATIONS[version]
    if (!migrate) throw new Error(`${name}: schemaVersion ${version}을(를) 변환할 수 없습니다`)
    items = migrate(items)
    version += 1
  }
  if (version !== CURRENT_SCHEMA_VERSION) {
    throw new Error(`${name}: 지원하지 않는 schemaVersion ${version}`)
  }
  return items as T[]
}

/** 데이터 묶음의 무결성 검사. 문제가 있으면 ValidationError */
export function validateDataset(data: Dataset): void {
  const errors: string[] = []
  const bookIds = new Set<string>()
  for (const b of data.books) {
    if (bookIds.has(b.id)) errors.push(`도서 ID 중복: ${b.id}`)
    bookIds.add(b.id)
    if (!isValidIsbn13(b.isbn)) errors.push(`${b.id}: ISBN 체크숫자 오류 (${b.isbn})`)
    if (!Number.isSafeInteger(b.listPrice)) errors.push(`${b.id}: 정가는 정수여야 합니다`)
  }
  const partnerIds = new Set<string>()
  for (const p of data.partners) {
    if (partnerIds.has(p.id)) errors.push(`거래처 ID 중복: ${p.id}`)
    partnerIds.add(p.id)
  }
  const voucherIds = new Set<string>()
  for (const v of data.vouchers) {
    if (voucherIds.has(v.id)) errors.push(`전표 ID 중복: ${v.id}`)
    voucherIds.add(v.id)
    if (!partnerIds.has(v.partnerId)) errors.push(`${v.id}: 없는 거래처 ${v.partnerId}`)
    for (const line of v.lines) {
      if (!bookIds.has(line.bookId)) errors.push(`${v.id}: 없는 도서 ${line.bookId}`)
    }
    errors.push(...findAmountMismatches(v))
  }
  if (errors.length > 0) throw new ValidationError(errors)
}

/** 원본 JSON 세 파일을 읽어 온다. 큰 파일이라 별도 묶음(chunk)으로 나눠 필요할 때 불러온다 */
export async function loadMockDataset(): Promise<Dataset> {
  const [books, partners, vouchers] = await Promise.all([
    import('../mock/books.json'),
    import('../mock/partners.json'),
    import('../mock/vouchers.json'),
  ])
  const data: Dataset = {
    books: readEnvelope<Book>(books.default, 'books.json'),
    partners: readEnvelope<Partner>(partners.default, 'partners.json'),
    vouchers: readEnvelope<Voucher>(vouchers.default, 'vouchers.json'),
  }
  validateDataset(data)
  return data
}
