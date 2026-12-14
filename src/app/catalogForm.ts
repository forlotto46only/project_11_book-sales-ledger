/**
 * 도서·거래처 등록/수정 폼의 값 다루기 (순수 함수).
 * 저장 직전 검증은 리포지토리도 하지만, 화면에서 먼저 칸별로 알려 준다.
 */
import { isValidIsbn13 } from '../domain/isbn'
import type { Book, Partner, TradeType } from '../domain/types'
import { isIsoDate } from '../domain/voucherValidation'
import { formatRateInput, parseNonNegativeInt, parseRatePercent } from './voucherForm'

export interface BookDraft {
  isbn: string
  title: string
  author: string
  listPrice: string
  publishedOn: string
  status: Book['status']
}

export interface PartnerDraft {
  name: string
  channel: Partner['channel']
  defaultTradeType: TradeType
  /** % 문자열 */
  defaultSupplyRate: string
  active: boolean
  memo: string
}

/** 칸 이름 → 오류 문구 */
export type FieldErrors<T> = Partial<Record<keyof T, string>>

export function emptyBookDraft(today: string): BookDraft {
  return { isbn: '', title: '', author: '', listPrice: '', publishedOn: today, status: 'active' }
}

export function bookToDraft(book: Book): BookDraft {
  return {
    isbn: book.isbn,
    title: book.title,
    author: book.author,
    listPrice: String(book.listPrice),
    publishedOn: book.publishedOn,
    status: book.status,
  }
}

/** ISBN 숫자 13자리를 979-11-xxxx-xxx-x 꼴로 맞추지 않고, 입력한 하이픈만 정리한다 */
export function normalizeIsbn(text: string): string {
  return text.trim().replace(/\s+/g, '').replace(/-{2,}/g, '-')
}

/**
 * 도서 폼 검증과 변환.
 * otherBooks는 중복 ISBN 확인용 (수정 중인 도서는 빼고 넘긴다).
 */
export function bookDraftToInput(
  draft: BookDraft,
  otherBooks: readonly Pick<Book, 'isbn'>[] = [],
): { input?: Omit<Book, 'id'>; errors: FieldErrors<BookDraft> } {
  const errors: FieldErrors<BookDraft> = {}
  const isbn = normalizeIsbn(draft.isbn)
  const digits = isbn.replace(/-/g, '')
  if (!isValidIsbn13(isbn)) errors.isbn = 'ISBN-13 형식이 아니거나 체크숫자가 맞지 않습니다'
  else if (otherBooks.some((b) => b.isbn.replace(/-/g, '') === digits)) errors.isbn = '이미 등록된 ISBN입니다'
  if (!draft.title.trim()) errors.title = '서명을 입력하세요'
  if (!draft.author.trim()) errors.author = '저자를 입력하세요'
  const listPrice = parseNonNegativeInt(draft.listPrice)
  if (listPrice === undefined) errors.listPrice = '정가는 0 이상의 원 단위 정수'
  if (!isIsoDate(draft.publishedOn)) errors.publishedOn = '발행일을 입력하세요'
  if (Object.keys(errors).length) return { errors }
  return {
    errors,
    input: {
      isbn,
      title: draft.title.trim(),
      author: draft.author.trim(),
      listPrice: listPrice!,
      publishedOn: draft.publishedOn,
      status: draft.status,
    },
  }
}

export function emptyPartnerDraft(): PartnerDraft {
  return { name: '', channel: 'bookstore', defaultTradeType: 'firm', defaultSupplyRate: '65', active: true, memo: '' }
}

export function partnerToDraft(partner: Partner): PartnerDraft {
  return {
    name: partner.name,
    channel: partner.channel,
    defaultTradeType: partner.defaultTradeType,
    defaultSupplyRate: formatRateInput(partner.defaultSupplyRateBp),
    active: partner.active,
    memo: partner.memo ?? '',
  }
}

/** 거래처 폼 검증과 변환. otherPartners는 같은 이름 확인용 */
export function partnerDraftToInput(
  draft: PartnerDraft,
  otherPartners: readonly Pick<Partner, 'name'>[] = [],
): { input?: Omit<Partner, 'id'>; errors: FieldErrors<PartnerDraft> } {
  const errors: FieldErrors<PartnerDraft> = {}
  const name = draft.name.trim()
  if (!name) errors.name = '거래처명을 입력하세요'
  else if (otherPartners.some((p) => p.name.trim() === name)) errors.name = '같은 이름의 거래처가 있습니다'
  const rate = parseRatePercent(draft.defaultSupplyRate)
  if (rate === undefined) errors.defaultSupplyRate = '공급률은 0.01~100 사이 (소수 둘째 자리까지)'
  if (Object.keys(errors).length) return { errors }
  const memo = draft.memo.trim()
  return {
    errors,
    input: {
      name,
      channel: draft.channel,
      defaultTradeType: draft.defaultTradeType,
      defaultSupplyRateBp: rate!,
      active: draft.active,
      // 수정 때 메모를 지우면 undefined로 덮어써 기존 메모를 없앤다
      memo: memo || undefined,
    },
  }
}
