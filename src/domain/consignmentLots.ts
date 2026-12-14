/**
 * 미정산 위탁 잔량을 "출고 때 공급률"별로 나눠 본다 (선입선출).
 * 위탁 정산 입력에서 정산 줄의 공급률을 원 위탁 출고의 공급률로 채우는 데 쓴다.
 * 결정: docs/decisions.md "위탁 정산 공급률"
 *
 * 규칙
 * - 위탁 출고 줄 하나가 잔량 묶음(lot) 하나가 된다. 날짜·전표 번호 순.
 * - 원 출고가 연결된 반품은 그 출고의 묶음에서 뺀다 (originLineIndex가 있으면 그 줄, 없으면 그 출고의 같은 도서 줄 앞에서부터).
 * - 원 출고가 없는 반품과 정산은 가장 먼저 출고된 묶음부터 뺀다 (선입선출).
 * - 뺄 묶음이 모자라면 남은 수량은 무시한다 (잔량 음수 경고는 report.consignmentBalances 쪽 몫).
 * 취소 전표, 현매 전표, asOf 이후 전표는 보지 않는다.
 */
import { compareVouchers } from './voucherOrder'
import type { IsoDate, RateBp, Voucher } from './types'

export interface ConsignmentLot {
  /** 원 위탁 출고 전표 */
  voucherId: string
  lineIndex: number
  date: IsoDate
  supplyRateBp: RateBp
  /** 아직 정산·반품되지 않은 수량 (양수) */
  remaining: number
}

/** 거래처 한 곳의 도서별 남은 위탁 묶음 (도서 ID → 오래된 순서의 묶음 목록, 남은 수량 0인 묶음은 뺀다) */
export function consignmentLots(
  vouchers: readonly Voucher[],
  partnerId: string,
  asOf: IsoDate,
): Map<string, ConsignmentLot[]> {
  const lotsByBook = new Map<string, ConsignmentLot[]>()
  const sorted = vouchers
    .filter(
      (v) => v.status === 'active' && v.tradeType === 'consignment' && v.partnerId === partnerId && v.date <= asOf,
    )
    .sort(compareVouchers)

  const take = (lots: ConsignmentLot[], quantity: number) => {
    let left = quantity
    for (const lot of lots) {
      if (left <= 0) break
      const used = Math.min(lot.remaining, left)
      lot.remaining -= used
      left -= used
    }
  }

  for (const voucher of sorted) {
    voucher.lines.forEach((line, lineIndex) => {
      let lots = lotsByBook.get(line.bookId)
      if (!lots) {
        lots = []
        lotsByBook.set(line.bookId, lots)
      }
      if (voucher.kind === 'shipment') {
        lots.push({
          voucherId: voucher.id,
          lineIndex,
          date: voucher.date,
          supplyRateBp: line.supplyRateBp,
          remaining: line.quantity,
        })
      } else if (voucher.kind === 'return' && voucher.originVoucherId) {
        const fromOrigin = lots.filter(
          (lot) =>
            lot.voucherId === voucher.originVoucherId &&
            (line.originLineIndex === undefined || lot.lineIndex === line.originLineIndex),
        )
        take(fromOrigin, -line.quantity)
      } else {
        // 원 출고 없는 반품(수량 음수)과 정산(수량 양수)
        take(lots, Math.abs(line.quantity))
      }
    })
  }

  for (const [bookId, lots] of lotsByBook) {
    const left = lots.filter((lot) => lot.remaining > 0)
    if (left.length) lotsByBook.set(bookId, left)
    else lotsByBook.delete(bookId)
  }
  return lotsByBook
}

/** 묶음 목록을 공급률별 수량으로 합친다 (먼저 나온 공급률 순서) */
export function lotsByRate(lots: readonly ConsignmentLot[]): Array<{ supplyRateBp: RateBp; quantity: number }> {
  const result: Array<{ supplyRateBp: RateBp; quantity: number }> = []
  for (const lot of lots) {
    const found = result.find((r) => r.supplyRateBp === lot.supplyRateBp)
    if (found) found.quantity += lot.remaining
    else result.push({ supplyRateBp: lot.supplyRateBp, quantity: lot.remaining })
  }
  return result
}
