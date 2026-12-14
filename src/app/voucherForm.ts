/**
 * 전표 입력 폼의 값 다루기 (순수 함수).
 * 화면은 입력 문자열을 그대로 들고 있다가, 저장할 때 이 모듈로 VoucherInput을 만든다.
 * 금액은 calcLineAmount로만 계산한다.
 */
import { calcLineAmount } from '../domain/money'
import type {
  ConsignmentBalance,
  IsoDate,
  ShipmentVoucher,
  ReturnVoucher,
  TradeType,
  Voucher,
  VoucherInput,
  VoucherKind,
} from '../domain/types'

export interface LineDraft {
  /** 화면에서 줄을 구분하는 키 */
  key: string
  bookId: string
  /** 사용자가 입력한 수량. 반품도 양수로 입력한다 (저장 시 음수로 바꾼다) */
  quantity: string
  listPrice: string
  /** 공급률 % 문자열 (예: "65", "65.5") */
  supplyRate: string
  /** 반품: 원 출고 전표의 줄 번호 */
  originLineIndex?: number
  /** 반품 가능 수량(원 출고 − 이전 반품) 또는 정산 전 미정산 잔량. 안내용 */
  limit?: number
}

export interface VoucherDraft {
  kind: VoucherKind
  date: IsoDate
  partnerId: string
  tradeType: TradeType
  memo: string
  /** 반품: 원 출고 전표 */
  originVoucherId: string
  /** 위탁 정산: 정산 대상 기간 */
  settlementFrom: IsoDate
  settlementTo: IsoDate
  lines: LineDraft[]
}

const RATE_RE = /^(\d{1,3})(?:\.(\d{1,2}))?$/

/** "65" → 6500, "65.5" → 6550, "65.25" → 6525. 형식이 틀리거나 범위(0.01~100%) 밖이면 undefined */
export function parseRatePercent(text: string): number | undefined {
  const m = RATE_RE.exec(text.trim())
  if (!m) return undefined
  const bp = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return bp >= 1 && bp <= 10000 ? bp : undefined
}

/** 6500 → "65", 6550 → "65.5", 6525 → "65.25" (입력칸 초깃값) */
export function formatRateInput(bp: number): string {
  const whole = Math.trunc(bp / 100)
  const frac = bp % 100
  if (frac === 0) return String(whole)
  return `${whole}.${String(frac).padStart(2, '0').replace(/0$/, '')}`
}

/** 0보다 큰 정수만 받는다. 쉼표는 무시 */
export function parsePositiveInt(text: string): number | undefined {
  const cleaned = text.replace(/,/g, '').trim()
  if (!/^\d+$/.test(cleaned)) return undefined
  const n = Number(cleaned)
  return Number.isSafeInteger(n) && n > 0 ? n : undefined
}

/** 0 이상의 정수 (정가용) */
export function parseNonNegativeInt(text: string): number | undefined {
  const cleaned = text.replace(/,/g, '').trim()
  if (!/^\d+$/.test(cleaned)) return undefined
  const n = Number(cleaned)
  return Number.isSafeInteger(n) ? n : undefined
}

/** 반품은 수량을 음수로 저장한다 */
export function signedQuantity(kind: VoucherKind, quantity: number): number {
  return kind === 'return' ? -quantity : quantity
}

/** 줄 금액 미리보기. 값이 덜 채워졌으면 undefined */
export function previewLineAmount(kind: VoucherKind, line: LineDraft): number | undefined {
  const qty = parsePositiveInt(line.quantity)
  const price = parseNonNegativeInt(line.listPrice)
  const rate = parseRatePercent(line.supplyRate)
  if (qty === undefined || price === undefined || rate === undefined) return undefined
  return calcLineAmount(price, rate, signedQuantity(kind, qty))
}

/** 줄 하나의 입력 오류 */
export function lineErrors(line: LineDraft): string[] {
  const errors: string[] = []
  if (!line.bookId) errors.push('도서를 고르세요')
  if (parsePositiveInt(line.quantity) === undefined) errors.push('수량은 1 이상의 정수')
  if (parseNonNegativeInt(line.listPrice) === undefined) errors.push('정가는 0 이상의 정수')
  if (parseRatePercent(line.supplyRate) === undefined) errors.push('공급률은 0.01~100 사이 (소수 둘째 자리까지)')
  if (line.limit !== undefined && (parsePositiveInt(line.quantity) ?? 0) > line.limit && line.originLineIndex !== undefined) {
    errors.push(`반품 가능 수량 ${line.limit}부를 넘습니다`)
  }
  return errors
}

/**
 * 미리 채운 줄(정산 잔량 목록, 원 출고 반품 줄 — limit이 있는 줄) 중 수량칸이 빈 줄은 저장 대상에서 뺀다.
 * 직접 추가한 줄은 비어 있어도 오류로 알린다.
 */
export function isBlankLine(line: LineDraft): boolean {
  return line.limit !== undefined && line.quantity.trim() === ''
}

export interface DraftResult {
  input?: VoucherInput
  /** 전표 머리 오류 */
  errors: string[]
  /** 줄 키 → 오류 */
  lineErrors: Record<string, string[]>
}

/** 입력 폼 값을 VoucherInput으로 바꾼다. 오류가 있으면 input이 없다 */
export function draftToInput(draft: VoucherDraft): DraftResult {
  const errors: string[] = []
  const byLine: Record<string, string[]> = {}
  if (!draft.partnerId) errors.push('거래처를 고르세요')
  if (!draft.date) errors.push('날짜를 입력하세요')
  if (draft.kind === 'settlement') {
    if (draft.tradeType !== 'consignment') errors.push('위탁 정산은 위탁 거래만 할 수 있습니다')
    if (!draft.settlementFrom || !draft.settlementTo || draft.settlementFrom > draft.settlementTo) {
      errors.push('정산 대상 기간을 확인하세요')
    }
  }
  const lines = draft.lines.filter((l) => !isBlankLine(l))
  if (lines.length === 0) errors.push('수량을 입력한 줄이 1개 이상 있어야 합니다')
  for (const line of lines) {
    const e = lineErrors(line)
    if (e.length) byLine[line.key] = e
  }
  if (errors.length || Object.keys(byLine).length) return { errors, lineErrors: byLine }

  const inputLines = lines.map((l) => ({
    bookId: l.bookId,
    quantity: signedQuantity(draft.kind, parsePositiveInt(l.quantity)!),
    listPrice: parseNonNegativeInt(l.listPrice)!,
    supplyRateBp: parseRatePercent(l.supplyRate)!,
    ...(l.originLineIndex !== undefined ? { originLineIndex: l.originLineIndex } : {}),
  }))
  const memo = draft.memo.trim() ? { memo: draft.memo.trim() } : {}
  const base = { date: draft.date, partnerId: draft.partnerId, lines: inputLines, ...memo }
  let input: VoucherInput
  if (draft.kind === 'shipment') {
    input = { ...base, kind: 'shipment', tradeType: draft.tradeType }
  } else if (draft.kind === 'return') {
    input = {
      ...base,
      kind: 'return',
      tradeType: draft.tradeType,
      ...(draft.originVoucherId ? { originVoucherId: draft.originVoucherId } : {}),
    }
  } else {
    input = {
      ...base,
      kind: 'settlement',
      tradeType: 'consignment',
      settlementPeriod: { from: draft.settlementFrom, to: draft.settlementTo },
    }
  }
  return { input, errors: [], lineErrors: {} }
}

/** 입력 줄의 수량·금액 합계 (미리보기) */
export function draftTotals(draft: VoucherDraft): { quantity: number; amount: number } {
  let quantity = 0
  let amount = 0
  for (const line of draft.lines) {
    const qty = parsePositiveInt(line.quantity)
    const lineAmount = previewLineAmount(draft.kind, line)
    if (qty !== undefined) quantity += signedQuantity(draft.kind, qty)
    if (lineAmount !== undefined) amount += lineAmount
  }
  return { quantity, amount }
}

/**
 * 위탁 반품·정산 후 미정산 잔량이 음수가 되는 도서를 찾는다 (저장은 허용, 화면 경고용).
 * balances는 reports.consignmentBalances(전표 날짜, 거래처)의 결과 — 잔량 0인 도서는 목록에 없으므로 0으로 본다.
 * 규칙은 docs/repository-interface.md 3장 6번, 도메인 checkVoucherInput의 경고와 같다.
 */
export function consignmentShortages(
  draft: Pick<VoucherDraft, 'kind' | 'tradeType' | 'lines'>,
  balances: readonly ConsignmentBalance[],
): Array<{ bookId: string; before: number; change: number; after: number }> {
  if (draft.tradeType !== 'consignment' || draft.kind === 'shipment') return []
  const delta = new Map<string, number>()
  for (const line of draft.lines) {
    const qty = parsePositiveInt(line.quantity)
    if (!line.bookId || qty === undefined) continue
    // 반품·정산 모두 잔량을 줄인다
    delta.set(line.bookId, (delta.get(line.bookId) ?? 0) - qty)
  }
  const remainingOf = new Map(balances.map((b) => [b.bookId, b.remaining]))
  const result: Array<{ bookId: string; before: number; change: number; after: number }> = []
  for (const [bookId, change] of delta) {
    const before = remainingOf.get(bookId) ?? 0
    if (before + change < 0) result.push({ bookId, before, change, after: before + change })
  }
  return result
}

/**
 * 원 출고 전표에서 반품 줄을 만든다. 도서별로 "원 출고 수량 − 이전 반품 누계"를 반품 가능 수량으로 둔다.
 * 같은 도서가 여러 줄에 있으면 첫 줄에 합쳐서 안내한다.
 */
export function returnLinesFromOrigin(
  origin: ShipmentVoucher,
  previousReturns: readonly ReturnVoucher[],
  makeKey: () => string,
): LineDraft[] {
  const returned = new Map<string, number>()
  for (const v of previousReturns) {
    if (v.status !== 'active' || v.originVoucherId !== origin.id) continue
    for (const l of v.lines) returned.set(l.bookId, (returned.get(l.bookId) ?? 0) - l.quantity)
  }
  const shipped = new Map<string, number>()
  for (const l of origin.lines) shipped.set(l.bookId, (shipped.get(l.bookId) ?? 0) + l.quantity)
  const seen = new Set<string>()
  const lines: LineDraft[] = []
  origin.lines.forEach((l, index) => {
    if (seen.has(l.bookId)) return
    seen.add(l.bookId)
    lines.push({
      key: makeKey(),
      bookId: l.bookId,
      quantity: '',
      listPrice: String(l.listPrice),
      supplyRate: formatRateInput(l.supplyRateBp),
      originLineIndex: index,
      limit: Math.max(0, (shipped.get(l.bookId) ?? 0) - (returned.get(l.bookId) ?? 0)),
    })
  })
  return lines
}

/** 모든 날짜를 포함하는 기준일. 취소 전 "지금까지의 전체 잔량"을 볼 때 쓴다 */
export const ALL_DATES_AS_OF: IsoDate = '9999-12-31'

/**
 * 위탁 출고 전표를 취소하면 미정산 위탁 잔량이 0보다 작아지는 도서를 찾는다 (화면 경고용).
 * 이미 정산·반품된 수량이 있는 위탁 출고를 취소하면 잔량이 음수가 된다.
 * balances는 reports.consignmentBalances(ALL_DATES_AS_OF, 거래처)의 결과 — 목록에 없는 도서는 잔량 0으로 본다.
 * 현매 전표, 반품·정산 전표의 취소는 잔량을 줄이지 않으므로 빈 목록.
 */
export function voidShortages(
  voucher: Voucher,
  balances: readonly ConsignmentBalance[],
): Array<{ bookId: string; before: number; change: number; after: number }> {
  if (voucher.status !== 'active' || voucher.kind !== 'shipment' || voucher.tradeType !== 'consignment') return []
  const delta = new Map<string, number>()
  for (const line of voucher.lines) delta.set(line.bookId, (delta.get(line.bookId) ?? 0) - line.quantity)
  const remainingOf = new Map(
    balances.filter((b) => b.partnerId === voucher.partnerId).map((b) => [b.bookId, b.remaining]),
  )
  const result: Array<{ bookId: string; before: number; change: number; after: number }> = []
  for (const [bookId, change] of delta) {
    const before = remainingOf.get(bookId) ?? 0
    if (before + change < 0) result.push({ bookId, before, change, after: before + change })
  }
  return result
}
