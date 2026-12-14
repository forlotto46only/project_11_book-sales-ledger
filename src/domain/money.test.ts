import { describe, expect, it } from 'vitest'
import { calcLineAmount, formatRateBp } from './money'

describe('calcLineAmount', () => {
  it('정가 × 공급률 × 수량을 원 단위로 계산한다', () => {
    expect(calcLineAmount(15000, 6500, 10)).toBe(97500)
    expect(calcLineAmount(18000, 6000, 20)).toBe(216000)
  })

  it('원 미만은 버린다', () => {
    // 13,800 × 61.5% = 8,487 → 3부 25,461
    expect(calcLineAmount(13800, 6150, 3)).toBe(25461)
    // 9,900 × 65.05% × 1 = 6,439.95 → 6,439
    expect(calcLineAmount(9900, 6505, 1)).toBe(6439)
  })

  it('반품(음수 수량)은 0 방향으로 버려 출고와 대칭이다', () => {
    expect(calcLineAmount(15000, 6500, -2)).toBe(-19500)
    expect(calcLineAmount(9900, 6505, -1)).toBe(-6439)
    expect(calcLineAmount(9900, 6505, -1)).toBe(-calcLineAmount(9900, 6505, 1))
  })

  it('결과가 0이면 -0이 아닌 0이다', () => {
    expect(Object.is(calcLineAmount(1, 1, -1), 0)).toBe(true)
  })

  it('정수가 아닌 값은 거부한다', () => {
    expect(() => calcLineAmount(15000.5, 6500, 1)).toThrow()
    expect(() => calcLineAmount(15000, 65.5, 1)).toThrow()
    expect(() => calcLineAmount(15000, 6500, 1.5)).toThrow()
  })

  it('안전한 정수 범위를 넘으면 거부한다', () => {
    expect(() => calcLineAmount(1_000_000_000, 10000, 1_000_000)).toThrow()
  })
})

describe('formatRateBp', () => {
  it('만분율을 백분율로 표기한다', () => {
    expect(formatRateBp(6500)).toBe('65.00%')
    expect(formatRateBp(6050)).toBe('60.50%')
    expect(formatRateBp(10000)).toBe('100.00%')
  })
})
