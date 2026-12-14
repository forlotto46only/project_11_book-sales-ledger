/**
 * 도메인 타입. 설계: docs/data-model.md 5장
 */

/** 거래 방식: 현매(firm) / 위탁(consignment) */
export type TradeType = 'firm' | 'consignment'
/** 전표 종류: 출고 / 반품 / 위탁 정산 */
export type VoucherKind = 'shipment' | 'return' | 'settlement'
/** 원 단위 정수 금액 */
export type Won = number
/** 만분율 정수 공급률 (6500 = 65.00%) */
export type RateBp = number
/** YYYY-MM-DD 날짜 문자열 (시간대 없음) */
export type IsoDate = string

export interface Book {
  id: string
  isbn: string
  title: string
  author: string
  listPrice: Won
  publishedOn: IsoDate
  status: 'active' | 'outOfPrint'
}

export interface Partner {
  id: string
  name: string
  channel: 'bookstore' | 'online' | 'wholesaler'
  defaultTradeType: TradeType
  defaultSupplyRateBp: RateBp
  active: boolean
  memo?: string
}

export interface VoucherLine {
  bookId: string
  /** 출고·정산은 양수, 반품은 음수 */
  quantity: number
  /** 거래 당시 정가 */
  listPrice: Won
  supplyRateBp: RateBp
  /** calcLineAmount 결과. 반품은 음수 */
  amount: Won
  /** 반품: 원 출고 전표의 몇 번째 줄인지 */
  originLineIndex?: number
}

interface VoucherBase {
  id: string
  date: IsoDate
  partnerId: string
  lines: VoucherLine[]
  status: 'active' | 'void'
  memo?: string
  /** 입력 시각 (ISO 8601) */
  createdAt: string
}

export interface ShipmentVoucher extends VoucherBase {
  kind: 'shipment'
  tradeType: TradeType
}

export interface ReturnVoucher extends VoucherBase {
  kind: 'return'
  tradeType: TradeType
  originVoucherId?: string
}

export interface SettlementVoucher extends VoucherBase {
  kind: 'settlement'
  tradeType: 'consignment'
  settlementPeriod: { from: IsoDate; to: IsoDate }
}

export type Voucher = ShipmentVoucher | ReturnVoucher | SettlementVoucher

export interface JsonEnvelope<T> {
  schemaVersion: 1
  items: T[]
}

/** 유니언 타입의 각 멤버에 Omit을 적용한다 */
export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

/** 전표 입력값: id·createdAt·status·amount는 저장 시 채운다 */
export type VoucherInput = DistributiveOmit<Voucher, 'id' | 'createdAt' | 'status' | 'lines'> & {
  lines: Omit<VoucherLine, 'amount'>[]
}

/** 집계 기간 조건 (from·to 모두 포함) */
export interface PeriodFilter {
  from: IsoDate
  to: IsoDate
  partnerId?: string
  bookId?: string
}

/** 매출 집계 결과. 매출 인식 규칙은 docs/data-model.md 3장 */
export interface SalesSummary {
  /** 현매 매출 (현매 반품 차감 후) */
  firmSales: Won
  /** 그중 현매 반품액 (음수) */
  firmReturns: Won
  /** 위탁 정산 매출 */
  settledSales: Won
  /** firmSales + settledSales */
  netSales: Won
  /** 기간 중 위탁 출고 수량 */
  consignmentShipped: number
  /** 기간 중 위탁 반품 수량 (음수) */
  consignmentReturned: number
}

/** 거래처 × 도서별 미정산 위탁 잔량 */
export interface ConsignmentBalance {
  partnerId: string
  bookId: string
  shipped: number
  /** 음수 */
  returned: number
  settled: number
  /** shipped + returned - settled */
  remaining: number
  /** 잔량 × 현재 정가 */
  remainingListValue: Won
  /** 잔량 × 현재 정가 × 원 위탁 출고 공급률 (남은 출고 묶음 선입선출, 묶음이 없는 수량은 거래처 기본 공급률) */
  remainingSupplyValue: Won
}
