/** 테스트용 작은 데이터 묶음. docs/data-model.md 4장의 예시를 그대로 담았다 */
import type { Book, Partner, Voucher, VoucherLine } from './types'
import { calcLineAmount } from './money'

export const fxBooks: Book[] = [
  { id: 'BK0001', isbn: '979-11-9999-001-2', title: '가상 도서 하나', author: '가상 저자', listPrice: 18000, publishedOn: '2025-01-01', status: 'active' },
  { id: 'BK0002', isbn: '979-11-9999-002-9', title: '가상 도서 둘', author: '가상 저자', listPrice: 15000, publishedOn: '2025-01-01', status: 'active' },
]

export const fxPartners: Partner[] = [
  { id: 'PT001', name: '현매서점', channel: 'bookstore', defaultTradeType: 'firm', defaultSupplyRateBp: 6500, active: true },
  { id: 'PT003', name: '위탁서점', channel: 'bookstore', defaultTradeType: 'consignment', defaultSupplyRateBp: 6000, active: true },
]

export function line(bookId: string, quantity: number, listPrice: number, supplyRateBp: number, originLineIndex?: number): VoucherLine {
  return {
    bookId,
    quantity,
    listPrice,
    supplyRateBp,
    amount: calcLineAmount(listPrice, supplyRateBp, quantity),
    ...(originLineIndex === undefined ? {} : { originLineIndex }),
  }
}

const at = (date: string) => `${date}T10:00:00+09:00`

export const fxVouchers: Voucher[] = [
  // 설계 문서 예시: 위탁 출고 20 → 반품 3 → 정산 12, 잔량 5
  { id: 'VC-2026-00001', kind: 'shipment', tradeType: 'consignment', date: '2026-01-05', partnerId: 'PT003', status: 'active', createdAt: at('2026-01-05'), lines: [line('BK0001', 20, 18000, 6000)] },
  { id: 'VC-2026-00002', kind: 'return', tradeType: 'consignment', date: '2026-02-10', partnerId: 'PT003', originVoucherId: 'VC-2026-00001', status: 'active', createdAt: at('2026-02-10'), lines: [line('BK0001', -3, 18000, 6000, 0)] },
  { id: 'VC-2026-00003', kind: 'settlement', tradeType: 'consignment', date: '2026-02-28', partnerId: 'PT003', settlementPeriod: { from: '2026-02-01', to: '2026-02-28' }, status: 'active', createdAt: at('2026-02-28'), lines: [line('BK0001', 12, 18000, 6000)] },
  // 현매: 출고 10부(₩97,500) + 1부(₩11,700), 반품 2부(−₩19,500)
  { id: 'VC-2026-00004', kind: 'shipment', tradeType: 'firm', date: '2026-01-20', partnerId: 'PT001', status: 'active', createdAt: at('2026-01-20'), lines: [line('BK0002', 10, 15000, 6500), line('BK0001', 1, 18000, 6500)] },
  { id: 'VC-2026-00005', kind: 'return', tradeType: 'firm', date: '2026-02-15', partnerId: 'PT001', originVoucherId: 'VC-2026-00004', status: 'active', createdAt: at('2026-02-15'), lines: [line('BK0002', -2, 15000, 6500, 0)] },
  // 취소 전표: 모든 집계에서 빠진다
  { id: 'VC-2026-00006', kind: 'shipment', tradeType: 'firm', date: '2026-02-20', partnerId: 'PT001', status: 'void', createdAt: at('2026-02-20'), lines: [line('BK0002', 100, 15000, 6500)] },
]
