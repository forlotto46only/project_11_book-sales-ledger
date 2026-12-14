import { describe, expect, it } from 'vitest'
import { emptySummary } from '../domain/report'
import type { SalesSummary } from '../domain/types'
import {
  compareValues,
  consignmentReturnRate,
  firmGrossSales,
  firmReturnRate,
  formatPermille,
  ratioPermille,
  sumSummaries,
  topByNetSales,
  niceScale,
  formatCompactWon,
} from './reportView'

const summary = (patch: Partial<SalesSummary>): SalesSummary => ({ ...emptySummary(), ...patch })

describe('반품률', () => {
  it('현매 반품률은 반품액 ÷ 반품 차감 전 출고액', () => {
    // 출고 100,000, 반품 -10,000 → 현매 매출 90,000
    const s = summary({ firmSales: 90_000, firmReturns: -10_000 })
    expect(firmGrossSales(s)).toBe(100_000)
    expect(firmReturnRate(s)).toBe(100)
    expect(formatPermille(firmReturnRate(s))).toBe('10.0%')
  })

  it('위탁 반품률은 수량 기준', () => {
    expect(consignmentReturnRate(summary({ consignmentShipped: 300, consignmentReturned: -37 }))).toBe(123)
  })

  it('분모가 0이면 표시하지 않는다', () => {
    expect(firmReturnRate(emptySummary())).toBeUndefined()
    expect(formatPermille(undefined)).toBe('—')
  })

  it('천분율 반올림과 표기', () => {
    expect(ratioPermille(1, 3)).toBe(333)
    expect(ratioPermille(2, 3)).toBe(667)
    expect(formatPermille(5)).toBe('0.5%')
    expect(formatPermille(1000)).toBe('100.0%')
    expect(formatPermille(-15)).toBe('-1.5%')
  })
})

describe('목록 가공', () => {
  it('topByNetSales는 순매출 큰 순서', () => {
    const rows = [
      { id: 'a', ...summary({ netSales: 10 }) },
      { id: 'b', ...summary({ netSales: 30 }) },
      { id: 'c', ...summary({ netSales: 20 }) },
    ]
    expect(topByNetSales(rows, 2).map((r) => r.id)).toEqual(['b', 'c'])
    expect(rows.map((r) => r.id)).toEqual(['a', 'b', 'c'])
  })

  it('sumSummaries는 항목별로 더한다', () => {
    const total = sumSummaries([
      summary({ firmSales: 100, firmReturns: -10, netSales: 100, consignmentShipped: 5 }),
      summary({ settledSales: 50, netSales: 50, consignmentReturned: -2 }),
    ])
    expect(total).toEqual({
      firmSales: 100,
      firmReturns: -10,
      settledSales: 50,
      netSales: 150,
      consignmentShipped: 5,
      consignmentReturned: -2,
    })
  })

  it('compareValues는 숫자·한국어 문자열을 정렬한다', () => {
    expect(['다', '가', '나'].sort((a, b) => compareValues(a, b, 'asc'))).toEqual(['가', '나', '다'])
    expect([1, 3, 2].sort((a, b) => compareValues(a, b, 'desc'))).toEqual([3, 2, 1])
  })
})

describe('그래프 눈금', () => {
  it('niceScale은 1·2·5 단위로 올린다', () => {
    expect(niceScale(37_000_000)).toEqual({ max: 40_000_000, step: 10_000_000 })
    expect(niceScale(9_100_000)).toEqual({ max: 10_000_000, step: 5_000_000 })
    expect(niceScale(7)).toEqual({ max: 8, step: 2 })
    expect(niceScale(0)).toEqual({ max: 4, step: 1 })
  })

  it('formatCompactWon', () => {
    expect(formatCompactWon(100_000_000)).toBe('1억')
    expect(formatCompactWon(150_000_000)).toBe('1.5억')
    expect(formatCompactWon(1_200_000_000)).toBe('12억')
    expect(formatCompactWon(25_000_000)).toBe('2,500만')
    expect(formatCompactWon(0)).toBe('0')
    expect(formatCompactWon(1_500)).toBe('1,500')
  })
})
