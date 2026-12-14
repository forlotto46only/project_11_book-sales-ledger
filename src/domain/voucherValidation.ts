/**
 * 전표 저장 시 검증. 규칙: docs/repository-interface.md 3장
 */
import { calcLineAmount } from './money'
import { balanceKey, consignmentQuantities } from './report'
import type { Book, Partner, Voucher, VoucherInput, VoucherLine } from './types'

export interface VoucherCheckContext {
  /** 이미 저장된 전표 (취소 전표 포함 가능, 검증에서는 무시) */
  vouchers: readonly Voucher[]
  partners: readonly Partner[]
  books: readonly Book[]
}

export interface VoucherCheckResult {
  /** 저장을 막는 오류 */
  errors: string[]
  /** 저장은 허용하지만 화면에서 확인할 경고 (예: 미정산 잔량 음수) */
  warnings: string[]
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function isIsoDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/** 입력 줄에 금액을 계산해 채운다 */
export function withAmounts(lines: VoucherInput['lines']): VoucherLine[] {
  return lines.map((line) => ({
    ...line,
    amount: calcLineAmount(line.listPrice, line.supplyRateBp, line.quantity),
  }))
}

/** 저장된 전표의 금액이 계산식과 맞지 않는 줄을 찾는다 (불러오기 검증용) */
export function findAmountMismatches(voucher: Voucher): string[] {
  const problems: string[] = []
  voucher.lines.forEach((line, i) => {
    const expected = calcLineAmount(line.listPrice, line.supplyRateBp, line.quantity)
    if (line.amount !== expected) {
      problems.push(`${voucher.id} ${i + 1}번째 줄 금액 ${line.amount}이(가) 계산값 ${expected}과(와) 다릅니다`)
    }
  })
  return problems
}

export function checkVoucherInput(input: VoucherInput, ctx: VoucherCheckContext): VoucherCheckResult {
  const errors: string[] = []
  const warnings: string[] = []

  if (!isIsoDate(input.date)) errors.push(`날짜 형식이 올바르지 않습니다: ${input.date}`)

  const partner = ctx.partners.find((p) => p.id === input.partnerId)
  if (!partner) errors.push(`거래처를 찾을 수 없습니다: ${input.partnerId}`)

  // 4. 정산 전표는 위탁만
  if (input.kind === 'settlement') {
    if (input.tradeType !== 'consignment') errors.push('위탁 정산 전표의 거래 방식은 위탁이어야 합니다')
    const period = input.settlementPeriod
    if (!period || !isIsoDate(period.from) || !isIsoDate(period.to) || period.from > period.to) {
      errors.push('정산 대상 기간이 올바르지 않습니다')
    }
  }

  // 1·2. 줄 검증
  if (input.lines.length === 0) errors.push('전표에는 품목 줄이 1개 이상 있어야 합니다')
  const bookIds = new Set(ctx.books.map((b) => b.id))
  input.lines.forEach((line, i) => {
    const at = `${i + 1}번째 줄:`
    if (!bookIds.has(line.bookId)) errors.push(`${at} 도서를 찾을 수 없습니다 (${line.bookId})`)
    if (!Number.isSafeInteger(line.quantity) || line.quantity === 0) {
      errors.push(`${at} 수량은 0이 아닌 정수여야 합니다`)
    } else if (input.kind === 'return' && line.quantity > 0) {
      errors.push(`${at} 반품 수량은 음수여야 합니다`)
    } else if (input.kind !== 'return' && line.quantity < 0) {
      errors.push(`${at} 출고·정산 수량은 양수여야 합니다`)
    }
    if (!Number.isSafeInteger(line.listPrice) || line.listPrice < 0) {
      errors.push(`${at} 정가는 0 이상의 원 단위 정수여야 합니다`)
    }
    if (!Number.isSafeInteger(line.supplyRateBp) || line.supplyRateBp < 1 || line.supplyRateBp > 10000) {
      errors.push(`${at} 공급률은 1~10000(만분율) 사이 정수여야 합니다`)
    }
  })

  // 5. 반품의 원 출고 전표 연결
  if (input.kind === 'return' && input.originVoucherId) {
    errors.push(...checkReturnOrigin(input, input.originVoucherId, ctx))
  }

  // 6. 위탁 반품·정산 후 미정산 잔량이 음수가 되면 경고
  if (errors.length === 0 && input.tradeType === 'consignment' && input.kind !== 'shipment') {
    const quantities = consignmentQuantities(ctx.vouchers, input.date, input.partnerId)
    const delta = new Map<string, number>()
    for (const line of input.lines) {
      const change = input.kind === 'return' ? line.quantity : -line.quantity
      delta.set(line.bookId, (delta.get(line.bookId) ?? 0) + change)
    }
    for (const [bookId, change] of delta) {
      const q = quantities.get(balanceKey(input.partnerId, bookId))
      const before = q ? q.shipped + q.returned - q.settled : 0
      if (before + change < 0) {
        warnings.push(`${bookId}: 미정산 위탁 잔량이 ${before}부인데 ${-change}부를 빼서 ${before + change}부가 됩니다`)
      }
    }
  }

  return { errors, warnings }
}

function checkReturnOrigin(input: VoucherInput, originId: string, ctx: VoucherCheckContext): string[] {
  const errors: string[] = []
  const origin = ctx.vouchers.find((v) => v.id === originId)
  if (!origin || origin.status !== 'active') return [`원 출고 전표를 찾을 수 없습니다: ${originId}`]
  if (origin.kind !== 'shipment') return [`원 전표가 출고 전표가 아닙니다: ${originId}`]
  if (origin.partnerId !== input.partnerId) errors.push('원 출고 전표의 거래처가 다릅니다')
  if (origin.tradeType !== input.tradeType) errors.push('원 출고 전표의 거래 방식이 다릅니다')
  if (origin.date > input.date) errors.push('반품일이 원 출고일보다 빠릅니다')

  // 도서별로 원 출고 수량 - 이전 반품 누계 를 넘지 않는지 확인한다
  const shipped = new Map<string, number>()
  for (const line of origin.lines) shipped.set(line.bookId, (shipped.get(line.bookId) ?? 0) + line.quantity)
  const returned = new Map<string, number>()
  for (const v of ctx.vouchers) {
    if (v.kind !== 'return' || v.status !== 'active' || v.originVoucherId !== originId) continue
    for (const line of v.lines) returned.set(line.bookId, (returned.get(line.bookId) ?? 0) - line.quantity)
  }
  input.lines.forEach((line, i) => {
    if (line.originLineIndex === undefined) return
    const originLine = origin.lines[line.originLineIndex]
    if (!originLine || originLine.bookId !== line.bookId) {
      errors.push(`${i + 1}번째 줄: 원 출고 전표의 ${line.originLineIndex + 1}번째 줄과 도서가 맞지 않습니다`)
    }
  })
  for (const line of input.lines) returned.set(line.bookId, (returned.get(line.bookId) ?? 0) - line.quantity)
  for (const [bookId, qty] of returned) {
    if (!input.lines.some((l) => l.bookId === bookId)) continue
    const max = shipped.get(bookId) ?? 0
    if (max === 0) errors.push(`${bookId}: 원 출고 전표에 없는 도서입니다`)
    else if (qty > max) errors.push(`${bookId}: 반품 누계 ${qty}부가 원 출고 수량 ${max}부를 넘습니다`)
  }
  return errors
}
