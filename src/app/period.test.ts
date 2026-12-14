import { describe, expect, it } from 'vitest'
import { formatMonth, lastDayOfMonth, presetPeriod, toIsoDate } from './period'

describe('presetPeriod', () => {
  it('이번 달은 1일부터 기준일까지', () => {
    expect(presetPeriod('thisMonth', '2026-12-14')).toEqual({ from: '2026-12-01', to: '2026-12-14' })
  })

  it('지난달은 말일까지, 해가 바뀌는 경우도 처리한다', () => {
    expect(presetPeriod('lastMonth', '2026-12-14')).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(presetPeriod('lastMonth', '2026-01-05')).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    expect(presetPeriod('lastMonth', '2028-03-01')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })

  it('올해는 1월 1일부터', () => {
    expect(presetPeriod('thisYear', '2026-12-14')).toEqual({ from: '2026-01-01', to: '2026-12-14' })
  })

  it('최근 12개월은 이번 달 포함 12개월', () => {
    expect(presetPeriod('last12Months', '2026-12-14')).toEqual({ from: '2026-01-01', to: '2026-12-14' })
    expect(presetPeriod('last12Months', '2026-11-30')).toEqual({ from: '2025-12-01', to: '2026-11-30' })
  })
})

describe('날짜 도우미', () => {
  it('lastDayOfMonth', () => {
    expect(lastDayOfMonth(2026, 2)).toBe(28)
    expect(lastDayOfMonth(2028, 2)).toBe(29)
    expect(lastDayOfMonth(2026, 12)).toBe(31)
  })

  it('toIsoDate는 현지 날짜를 쓴다', () => {
    expect(toIsoDate(new Date(2026, 0, 9))).toBe('2026-01-09')
  })

  it('formatMonth', () => {
    expect(formatMonth('2026-03')).toBe('2026년 3월')
  })
})
