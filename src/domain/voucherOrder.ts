// consignmentLots.ts와 report.ts가 함께 쓰므로 따로 둔다 (순환 참조 방지).
import type { Voucher } from './types'

/** 날짜 오름차순, 같은 날은 ID 순 */
export function compareVouchers(a: Voucher, b: Voucher): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}
