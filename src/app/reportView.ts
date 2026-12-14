/**
 * 집계 화면에서 쓰는 계산 도우미 (순수 함수).
 * 매출 집계 자체는 리포지토리(ReportRepository)가 하고, 여기서는 보여 주기 위한 가공만 한다.
 */
import type { SalesSummary } from '../domain/types'

/** 현매 출고액 (반품 차감 전) */
export function firmGrossSales(s: SalesSummary): number {
  return s.firmSales - s.firmReturns
}

/**
 * 비율을 천분율 정수로 계산한다 (123 = 12.3%). 분모가 0이면 undefined.
 * 금액은 정수 그대로 쓰고, 나눗셈은 표기용 비율에만 쓴다.
 */
export function ratioPermille(numerator: number, denominator: number): number | undefined {
  if (denominator === 0) return undefined
  return Math.round((numerator * 1000) / denominator)
}

/** 천분율을 "12.3%"로. undefined면 "—" */
export function formatPermille(permille: number | undefined): string {
  if (permille === undefined) return '—'
  const sign = permille < 0 ? '-' : ''
  const abs = Math.abs(permille)
  return `${sign}${Math.trunc(abs / 10)}.${abs % 10}%`
}

/** 현매 반품률 = 현매 반품액 ÷ 현매 출고액 (금액 기준) */
export function firmReturnRate(s: SalesSummary): number | undefined {
  return ratioPermille(-s.firmReturns, firmGrossSales(s))
}

/** 위탁 반품률 = 위탁 반품 수량 ÷ 위탁 출고 수량 (수량 기준) */
export function consignmentReturnRate(s: SalesSummary): number | undefined {
  return ratioPermille(-s.consignmentReturned, s.consignmentShipped)
}

/** 순매출이 큰 순서로 앞에서 n개. 같으면 원래 순서를 지킨다 */
export function topByNetSales<T extends SalesSummary>(rows: readonly T[], n: number): T[] {
  return [...rows].sort((a, b) => b.netSales - a.netSales).slice(0, n)
}

/** 여러 줄의 합계 */
export function sumSummaries(rows: readonly SalesSummary[]): SalesSummary {
  const total: SalesSummary = {
    firmSales: 0,
    firmReturns: 0,
    settledSales: 0,
    netSales: 0,
    consignmentShipped: 0,
    consignmentReturned: 0,
  }
  for (const r of rows) {
    total.firmSales += r.firmSales
    total.firmReturns += r.firmReturns
    total.settledSales += r.settledSales
    total.netSales += r.netSales
    total.consignmentShipped += r.consignmentShipped
    total.consignmentReturned += r.consignmentReturned
  }
  return total
}

export type SortDirection = 'asc' | 'desc'

/** 표 정렬용 비교 (문자열은 한국어 순서) */
export function compareValues(a: string | number, b: string | number, direction: SortDirection): number {
  const result = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'ko')
  return direction === 'asc' ? result : -result
}

/** 그래프 세로축의 보기 좋은 최댓값과 눈금 간격 (1·2·5 × 10의 거듭제곱) */
export function niceScale(max: number, tickCount = 4): { max: number; step: number } {
  if (max <= 0) return { max: tickCount, step: 1 }
  const rough = max / tickCount
  let magnitude = 1
  while (magnitude * 10 <= rough) magnitude *= 10
  const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? magnitude * 10
  return { max: Math.ceil(max / step) * step, step }
}

/** 축 눈금용 짧은 금액 표기: 100000000 → "1억", 150000000 → "1.5억", 25000000 → "2,500만" */
export function formatCompactWon(amount: number): string {
  if (Math.abs(amount) >= 100_000_000 && amount % 10_000_000 === 0) {
    const tenths = amount / 10_000_000
    const whole = Math.trunc(tenths / 10).toLocaleString('ko-KR')
    return tenths % 10 === 0 ? `${whole}억` : `${whole}.${Math.abs(tenths % 10)}억`
  }
  if (amount !== 0 && amount % 10_000 === 0) return `${(amount / 10_000).toLocaleString('ko-KR')}만`
  return amount.toLocaleString('ko-KR')
}
