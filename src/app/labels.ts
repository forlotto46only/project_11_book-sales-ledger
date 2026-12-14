/** 화면에 보이는 한국어 이름 */
import type { Book, Partner, TradeType, VoucherKind } from '../domain/types'

export const TRADE_TYPE_LABELS: Record<TradeType, string> = {
  firm: '현매',
  consignment: '위탁',
}

export const VOUCHER_KIND_LABELS: Record<VoucherKind, string> = {
  shipment: '출고',
  return: '반품',
  settlement: '위탁 정산',
}

export const CHANNEL_LABELS: Record<Partner['channel'], string> = {
  bookstore: '서점',
  online: '온라인몰',
  wholesaler: '도매',
}

export const BOOK_STATUS_LABELS: Record<Book['status'], string> = {
  active: '판매 중',
  outOfPrint: '절판',
}
