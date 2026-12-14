/**
 * 리포지토리 인터페이스의 JSON 구현체.
 * - 시작할 때 받은 데이터(원본 JSON)를 메모리에 올린다.
 * - 입력·수정 내용은 메모리와 저장소(브라우저 localStorage 등)에 저장한다.
 * - reset()으로 원본 JSON 상태로 되돌린다 ("가상 데이터 초기화").
 * 집계는 src/domain/의 순수 함수를 호출한다.
 */
import { NotFoundError, ValidationError } from '../../domain/errors'
import { isValidIsbn13 } from '../../domain/isbn'
import {
  compareVouchers,
  consignmentBalances,
  findReturns,
  monthlySummary,
  salesSummary,
  summaryByBook,
  summaryByPartner,
} from '../../domain/report'
import type { Book, Partner, Voucher, VoucherInput } from '../../domain/types'
import { checkVoucherInput, withAmounts } from '../../domain/voucherValidation'
import type {
  BookFilter,
  BookRepository,
  PartnerFilter,
  PartnerRepository,
  ReportRepository,
  Repositories,
  VoucherFilter,
  VoucherRepository,
} from '../repositories'
import { CURRENT_SCHEMA_VERSION, type Dataset, validateDataset } from './dataset'

/** localStorage와 같은 모양의 저장소 */
export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface JsonRepositoryOptions {
  /** 지정하면 입력 내용을 이 저장소에 보관하고 다음 시작 때 불러온다 */
  storage?: KeyValueStorage
  storageKey?: string
  /** 현재 시각 (테스트에서 고정용) */
  now?: () => Date
}

export interface JsonRepositories extends Repositories {
  /** 입력 내용을 버리고 원본 JSON 상태로 되돌린다 */
  reset(): Promise<void>
}

export const DEFAULT_STORAGE_KEY = 'book-sales-ledger:data'

const clone = <T>(value: T): T => structuredClone(value)

function includesText(haystack: string, query: string): boolean {
  return haystack.toLowerCase().includes(query.trim().toLowerCase())
}

function nextId(existing: readonly string[], prefix: string, width: number): string {
  let max = 0
  for (const id of existing) {
    if (!id.startsWith(prefix)) continue
    const n = Number(id.slice(prefix.length))
    if (Number.isInteger(n) && n > max) max = n
  }
  return `${prefix}${String(max + 1).padStart(width, '0')}`
}

function checkBook(book: Omit<Book, 'id'>): string[] {
  const errors: string[] = []
  if (!book.title?.trim()) errors.push('서명을 입력하세요')
  if (!isValidIsbn13(book.isbn)) errors.push(`ISBN-13이 올바르지 않습니다: ${book.isbn}`)
  if (!Number.isSafeInteger(book.listPrice) || book.listPrice < 0) errors.push('정가는 0 이상의 원 단위 정수여야 합니다')
  return errors
}

function checkPartner(partner: Omit<Partner, 'id'>): string[] {
  const errors: string[] = []
  if (!partner.name?.trim()) errors.push('거래처명을 입력하세요')
  const rate = partner.defaultSupplyRateBp
  if (!Number.isSafeInteger(rate) || rate < 1 || rate > 10000) errors.push('공급률은 1~10000(만분율) 사이 정수여야 합니다')
  return errors
}

export function createJsonRepositories(seed: Dataset, options: JsonRepositoryOptions = {}): JsonRepositories {
  const { storage, storageKey = DEFAULT_STORAGE_KEY, now = () => new Date() } = options
  let state: Dataset = loadState()

  function loadState(): Dataset {
    const saved = storage?.getItem(storageKey)
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as { schemaVersion: number } & Dataset
        if (parsed.schemaVersion === CURRENT_SCHEMA_VERSION) {
          const data = { books: parsed.books, partners: parsed.partners, vouchers: parsed.vouchers }
          validateDataset(data)
          return data
        }
      } catch {
        // 저장된 내용이 깨졌으면 원본으로 시작한다
      }
      storage?.removeItem(storageKey)
    }
    return clone(seed)
  }

  function persist(): void {
    storage?.setItem(storageKey, JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, ...state }))
  }

  const books: BookRepository = {
    async list(filter: BookFilter = {}) {
      return clone(
        state.books.filter(
          (b) =>
            (!filter.status || b.status === filter.status) &&
            (!filter.query ||
              includesText(b.title, filter.query) ||
              includesText(b.author, filter.query) ||
              b.isbn.replace(/-/g, '').includes(filter.query.replace(/-/g, '').trim())),
        ),
      )
    },
    async get(id) {
      const book = state.books.find((b) => b.id === id)
      return book && clone(book)
    },
    async create(input) {
      const errors = checkBook(input)
      if (errors.length) throw new ValidationError(errors)
      const book: Book = { ...clone(input), id: nextId(state.books.map((b) => b.id), 'BK', 4) }
      state.books.push(book)
      persist()
      return clone(book)
    },
    async update(id, patch) {
      const index = state.books.findIndex((b) => b.id === id)
      if (index < 0) throw new NotFoundError(`도서를 찾을 수 없습니다: ${id}`)
      const updated: Book = { ...state.books[index], ...clone(patch), id }
      const errors = checkBook(updated)
      if (errors.length) throw new ValidationError(errors)
      state.books[index] = updated
      persist()
      return clone(updated)
    },
  }

  const partners: PartnerRepository = {
    async list(filter: PartnerFilter = {}) {
      return clone(
        state.partners.filter(
          (p) =>
            (!filter.query || includesText(p.name, filter.query)) &&
            (!filter.tradeType || p.defaultTradeType === filter.tradeType) &&
            (!filter.channel || p.channel === filter.channel) &&
            (filter.active === undefined || p.active === filter.active),
        ),
      )
    },
    async get(id) {
      const partner = state.partners.find((p) => p.id === id)
      return partner && clone(partner)
    },
    async create(input) {
      const errors = checkPartner(input)
      if (errors.length) throw new ValidationError(errors)
      const partner: Partner = { ...clone(input), id: nextId(state.partners.map((p) => p.id), 'PT', 3) }
      state.partners.push(partner)
      persist()
      return clone(partner)
    },
    async update(id, patch) {
      const index = state.partners.findIndex((p) => p.id === id)
      if (index < 0) throw new NotFoundError(`거래처를 찾을 수 없습니다: ${id}`)
      const updated: Partner = { ...state.partners[index], ...clone(patch), id }
      const errors = checkPartner(updated)
      if (errors.length) throw new ValidationError(errors)
      state.partners[index] = updated
      persist()
      return clone(updated)
    },
  }

  const vouchers: VoucherRepository = {
    async list(filter: VoucherFilter = {}) {
      return clone(
        state.vouchers
          .filter(
            (v) =>
              (filter.includeVoid || v.status === 'active') &&
              (!filter.from || v.date >= filter.from) &&
              (!filter.to || v.date <= filter.to) &&
              (!filter.partnerId || v.partnerId === filter.partnerId) &&
              (!filter.kind || v.kind === filter.kind) &&
              (!filter.tradeType || v.tradeType === filter.tradeType) &&
              (!filter.bookId || v.lines.some((l) => l.bookId === filter.bookId)),
          )
          .sort(compareVouchers),
      )
    },
    async get(id) {
      const voucher = state.vouchers.find((v) => v.id === id)
      return voucher && clone(voucher)
    },
    async create(input: VoucherInput) {
      const { errors } = checkVoucherInput(input, state)
      if (errors.length) throw new ValidationError(errors)
      const year = input.date.slice(0, 4)
      const voucher = {
        ...clone(input),
        id: nextId(state.vouchers.map((v) => v.id), `VC-${year}-`, 5),
        lines: withAmounts(input.lines),
        status: 'active',
        createdAt: now().toISOString(),
      } as Voucher
      state.vouchers.push(voucher)
      persist()
      return clone(voucher)
    },
    async void(id, reason) {
      const voucher = state.vouchers.find((v) => v.id === id)
      if (!voucher) throw new NotFoundError(`전표를 찾을 수 없습니다: ${id}`)
      if (voucher.status === 'void') throw new ValidationError([`이미 취소된 전표입니다: ${id}`])
      const linkedReturns = state.vouchers.filter(
        (v) => v.kind === 'return' && v.status === 'active' && v.originVoucherId === id,
      )
      if (linkedReturns.length > 0) {
        throw new ValidationError([
          `이 출고에 연결된 반품 전표가 있어 취소할 수 없습니다: ${linkedReturns.map((v) => v.id).join(', ')}`,
        ])
      }
      voucher.status = 'void'
      if (reason?.trim()) {
        voucher.memo = voucher.memo ? `${voucher.memo} / 취소 사유: ${reason.trim()}` : `취소 사유: ${reason.trim()}`
      }
      persist()
      return clone(voucher)
    },
  }

  const reports: ReportRepository = {
    async summary(filter) {
      return salesSummary(state.vouchers, filter)
    },
    async monthly(filter) {
      return monthlySummary(state.vouchers, filter)
    },
    async byBook(filter) {
      return summaryByBook(state.vouchers, filter)
    },
    async byPartner(filter) {
      return summaryByPartner(state.vouchers, filter)
    },
    async consignmentBalances(asOf, partnerId) {
      return consignmentBalances(state.vouchers, state.books, state.partners, asOf, partnerId)
    },
    async returns(filter) {
      return clone(findReturns(state.vouchers, filter))
    },
  }

  return {
    books,
    partners,
    vouchers,
    reports,
    async reset() {
      storage?.removeItem(storageKey)
      state = clone(seed)
    },
  }
}
