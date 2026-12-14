/**
 * 데이터 접근 계층(리포지토리) 인터페이스. 설계: docs/repository-interface.md
 *
 * 화면은 이 인터페이스만 사용한다. 지금은 JSON 구현체(src/data/json/)를 쓰고,
 * 이후 실제 DB/API 구현체로 이 계층만 교체한다.
 * 모든 메서드는 Promise를 돌려준다.
 */
import type {
  Book,
  ConsignmentBalance,
  IsoDate,
  Partner,
  PeriodFilter,
  ReturnVoucher,
  SalesSummary,
  TradeType,
  Voucher,
  VoucherInput,
  VoucherKind,
} from '../domain/types'

export type { ConsignmentBalance, PeriodFilter, SalesSummary, VoucherInput }

export interface BookFilter {
  /** 서명·저자·ISBN 부분 일치 */
  query?: string
  status?: Book['status']
}

export interface PartnerFilter {
  /** 거래처명 부분 일치 */
  query?: string
  tradeType?: TradeType
  channel?: Partner['channel']
  active?: boolean
}

export interface VoucherFilter {
  from?: IsoDate
  to?: IsoDate
  partnerId?: string
  /** 이 도서가 들어 있는 전표 */
  bookId?: string
  kind?: VoucherKind
  tradeType?: TradeType
  /** 취소 전표 포함 여부 (기본 false) */
  includeVoid?: boolean
}

export interface BookRepository {
  list(filter?: BookFilter): Promise<Book[]>
  get(id: string): Promise<Book | undefined>
  create(input: Omit<Book, 'id'>): Promise<Book>
  update(id: string, patch: Partial<Omit<Book, 'id'>>): Promise<Book>
}

export interface PartnerRepository {
  list(filter?: PartnerFilter): Promise<Partner[]>
  get(id: string): Promise<Partner | undefined>
  create(input: Omit<Partner, 'id'>): Promise<Partner>
  update(id: string, patch: Partial<Omit<Partner, 'id'>>): Promise<Partner>
}

export interface VoucherRepository {
  /** 날짜 오름차순 */
  list(filter?: VoucherFilter): Promise<Voucher[]>
  get(id: string): Promise<Voucher | undefined>
  /** 검증 실패 시 ValidationError */
  create(input: VoucherInput): Promise<Voucher>
  /** 삭제 대신 취소 처리 */
  void(id: string, reason?: string): Promise<Voucher>
}

export interface ReportRepository {
  summary(filter: PeriodFilter): Promise<SalesSummary>
  /** month: YYYY-MM. 거래가 없는 달도 포함 */
  monthly(filter: PeriodFilter): Promise<Array<{ month: string } & SalesSummary>>
  byBook(filter: PeriodFilter): Promise<Array<{ bookId: string } & SalesSummary>>
  byPartner(filter: PeriodFilter): Promise<Array<{ partnerId: string } & SalesSummary>>
  /** 미정산 위탁 잔량 (잔량 0은 제외) */
  consignmentBalances(asOf: IsoDate, partnerId?: string): Promise<ConsignmentBalance[]>
  returns(filter: PeriodFilter & { tradeType?: TradeType }): Promise<ReturnVoucher[]>
}

export interface Repositories {
  books: BookRepository
  partners: PartnerRepository
  vouchers: VoucherRepository
  reports: ReportRepository
}
