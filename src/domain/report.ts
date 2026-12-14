/**
 * 매출 인식과 집계. 데이터 출처와 무관한 순수 함수.
 * 규칙: docs/data-model.md 3장
 *
 * | 전표 \ 거래 방식 | 현매         | 위탁                  |
 * | 출고             | 매출 +       | 위탁 재고 +           |
 * | 반품             | 매출 − (음수) | 위탁 재고 −           |
 * | 위탁 정산        | —            | 매출 +, 위탁 재고 −   |
 */
import { consignmentLots, type ConsignmentLot } from './consignmentLots'
import { calcLineAmount } from './money'
import { compareVouchers } from './voucherOrder'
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
  VoucherLine,
} from './types'

export { compareVouchers }

export interface LineEntry {
  voucher: Voucher
  line: VoucherLine
}

export function emptySummary(): SalesSummary {
  return {
    firmSales: 0,
    firmReturns: 0,
    settledSales: 0,
    netSales: 0,
    consignmentShipped: 0,
    consignmentReturned: 0,
  }
}

function inPeriod(date: IsoDate, from: IsoDate, to: IsoDate): boolean {
  return date >= from && date <= to
}

/** 취소되지 않은 전표 중 조건에 맞는 줄을 꺼낸다 */
export function activeLines(vouchers: readonly Voucher[], filter: PeriodFilter): LineEntry[] {
  const result: LineEntry[] = []
  for (const voucher of vouchers) {
    if (voucher.status !== 'active') continue
    if (!inPeriod(voucher.date, filter.from, filter.to)) continue
    if (filter.partnerId && voucher.partnerId !== filter.partnerId) continue
    for (const line of voucher.lines) {
      if (filter.bookId && line.bookId !== filter.bookId) continue
      result.push({ voucher, line })
    }
  }
  return result
}

/** 줄 하나를 집계에 더한다 (summary를 직접 바꾼다) */
export function addLine(summary: SalesSummary, { voucher, line }: LineEntry): void {
  if (voucher.kind === 'settlement') {
    summary.settledSales += line.amount
  } else if (voucher.tradeType === 'firm') {
    summary.firmSales += line.amount
    if (voucher.kind === 'return') summary.firmReturns += line.amount
  } else if (voucher.kind === 'shipment') {
    summary.consignmentShipped += line.quantity
  } else {
    summary.consignmentReturned += line.quantity
  }
  summary.netSales = summary.firmSales + summary.settledSales
}

export function summarize(entries: readonly LineEntry[]): SalesSummary {
  const summary = emptySummary()
  for (const entry of entries) addLine(summary, entry)
  return summary
}

/** 기간 합계 */
export function salesSummary(vouchers: readonly Voucher[], filter: PeriodFilter): SalesSummary {
  return summarize(activeLines(vouchers, filter))
}

/** from~to 사이의 모든 달(YYYY-MM)을 차례로 돌려준다 */
export function monthsBetween(from: IsoDate, to: IsoDate): string[] {
  const months: string[] = []
  let year = Number(from.slice(0, 4))
  let month = Number(from.slice(5, 7))
  const endKey = to.slice(0, 7)
  for (;;) {
    const key = `${year}-${String(month).padStart(2, '0')}`
    if (key > endKey) break
    months.push(key)
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
  return months
}

function groupSummaries(entries: readonly LineEntry[], keyOf: (e: LineEntry) => string, keys: string[] = []) {
  const map = new Map<string, SalesSummary>(keys.map((k) => [k, emptySummary()]))
  for (const entry of entries) {
    const key = keyOf(entry)
    let summary = map.get(key)
    if (!summary) {
      summary = emptySummary()
      map.set(key, summary)
    }
    addLine(summary, entry)
  }
  return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
}

/** 월별 집계. 거래가 없는 달도 0으로 채워 기간의 모든 달을 돌려준다 */
export function monthlySummary(
  vouchers: readonly Voucher[],
  filter: PeriodFilter,
): Array<{ month: string } & SalesSummary> {
  return groupSummaries(
    activeLines(vouchers, filter),
    (e) => e.voucher.date.slice(0, 7),
    monthsBetween(filter.from, filter.to),
  ).map(([month, s]) => ({ month, ...s }))
}

/** 도서별 집계 (거래가 있는 도서만, 도서 ID 순) */
export function summaryByBook(
  vouchers: readonly Voucher[],
  filter: PeriodFilter,
): Array<{ bookId: string } & SalesSummary> {
  return groupSummaries(activeLines(vouchers, filter), (e) => e.line.bookId).map(([bookId, s]) => ({
    bookId,
    ...s,
  }))
}

/** 거래처별 집계 (거래가 있는 거래처만, 거래처 ID 순) */
export function summaryByPartner(
  vouchers: readonly Voucher[],
  filter: PeriodFilter,
): Array<{ partnerId: string } & SalesSummary> {
  return groupSummaries(activeLines(vouchers, filter), (e) => e.voucher.partnerId).map(
    ([partnerId, s]) => ({ partnerId, ...s }),
  )
}

/** 거래처 × 도서별 위탁 수량 누계 (asOf 날짜까지, 취소 전표 제외) */
export function consignmentQuantities(
  vouchers: readonly Voucher[],
  asOf: IsoDate,
  partnerId?: string,
): Map<string, { partnerId: string; bookId: string; shipped: number; returned: number; settled: number }> {
  const map = new Map<string, { partnerId: string; bookId: string; shipped: number; returned: number; settled: number }>()
  for (const voucher of vouchers) {
    if (voucher.status !== 'active' || voucher.tradeType !== 'consignment') continue
    if (voucher.date > asOf) continue
    if (partnerId && voucher.partnerId !== partnerId) continue
    for (const line of voucher.lines) {
      const key = balanceKey(voucher.partnerId, line.bookId)
      let row = map.get(key)
      if (!row) {
        row = { partnerId: voucher.partnerId, bookId: line.bookId, shipped: 0, returned: 0, settled: 0 }
        map.set(key, row)
      }
      if (voucher.kind === 'shipment') row.shipped += line.quantity
      else if (voucher.kind === 'return') row.returned += line.quantity
      else row.settled += line.quantity
    }
  }
  return map
}

export function balanceKey(partnerId: string, bookId: string): string {
  return `${partnerId}|${bookId}`
}

/**
 * 미정산 잔량의 공급가 기준 금액.
 * 위탁 정산은 원 위탁 출고의 공급률로 하므로(docs/decisions.md "위탁 정산 공급률"),
 * 잔량을 남은 출고 묶음(선입선출)으로 나눠 묶음별로 현재 정가 × 출고 공급률을 계산해 더한다.
 * 묶음으로 설명되지 않는 수량(잔량 음수 포함)은 거래처 기본 공급률로 계산한다.
 */
export function remainingSupplyValue(
  listPrice: number,
  defaultSupplyRateBp: number,
  remaining: number,
  lots: readonly ConsignmentLot[],
): number {
  let left = remaining
  let total = 0
  for (const lot of lots) {
    if (left <= 0) break
    const used = Math.min(lot.remaining, left)
    total += calcLineAmount(listPrice, lot.supplyRateBp, used)
    left -= used
  }
  if (left !== 0) total += calcLineAmount(listPrice, defaultSupplyRateBp, left)
  return total
}

/**
 * 미정산 위탁 잔량 (asOf 날짜까지). 잔량이 0인 줄은 뺀다.
 * 금액은 현재 정가 기준과, 현재 정가 × 원 위탁 출고 공급률 기준(remainingSupplyValue) 두 가지.
 */
export function consignmentBalances(
  vouchers: readonly Voucher[],
  books: readonly Book[],
  partners: readonly Partner[],
  asOf: IsoDate,
  partnerId?: string,
): ConsignmentBalance[] {
  const bookById = new Map(books.map((b) => [b.id, b]))
  const partnerById = new Map(partners.map((p) => [p.id, p]))
  const rows: ConsignmentBalance[] = []
  const lotsByPartner = new Map<string, Map<string, ConsignmentLot[]>>()
  const lotsOf = (pid: string, bookId: string): ConsignmentLot[] => {
    let lots = lotsByPartner.get(pid)
    if (!lots) {
      lots = consignmentLots(vouchers, pid, asOf)
      lotsByPartner.set(pid, lots)
    }
    return lots.get(bookId) ?? []
  }
  for (const q of consignmentQuantities(vouchers, asOf, partnerId).values()) {
    const remaining = q.shipped + q.returned - q.settled
    if (remaining === 0) continue
    const book = bookById.get(q.bookId)
    const partner = partnerById.get(q.partnerId)
    if (!book) throw new Error(`도서를 찾을 수 없습니다: ${q.bookId}`)
    if (!partner) throw new Error(`거래처를 찾을 수 없습니다: ${q.partnerId}`)
    rows.push({
      ...q,
      remaining,
      remainingListValue: book.listPrice * remaining,
      remainingSupplyValue: remainingSupplyValue(
        book.listPrice,
        partner.defaultSupplyRateBp,
        remaining,
        lotsOf(q.partnerId, q.bookId),
      ),
    })
  }
  return rows.sort((a, b) =>
    a.partnerId === b.partnerId ? (a.bookId < b.bookId ? -1 : 1) : a.partnerId < b.partnerId ? -1 : 1,
  )
}

/** 반품 전표 조회 (취소 전표 제외, 날짜 순) */
export function findReturns(
  vouchers: readonly Voucher[],
  filter: PeriodFilter & { tradeType?: TradeType },
): ReturnVoucher[] {
  return vouchers
    .filter((v): v is ReturnVoucher => v.kind === 'return' && v.status === 'active')
    .filter((v) => inPeriod(v.date, filter.from, filter.to))
    .filter((v) => !filter.partnerId || v.partnerId === filter.partnerId)
    .filter((v) => !filter.tradeType || v.tradeType === filter.tradeType)
    .filter((v) => !filter.bookId || v.lines.some((l) => l.bookId === filter.bookId))
    .sort(compareVouchers)
}
