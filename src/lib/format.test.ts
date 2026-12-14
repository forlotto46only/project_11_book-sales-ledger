import { describe, expect, it } from 'vitest'
import { formatWon } from './format'

describe('formatWon', () => {
  it('천 단위마다 쉼표를 넣고 ₩ 기호를 붙인다', () => {
    expect(formatWon(1234567)).toBe('₩1,234,567')
  })

  it('0원을 표기한다', () => {
    expect(formatWon(0)).toBe('₩0')
  })

  it('음수(반품 등)는 앞에 - 를 붙인다', () => {
    expect(formatWon(-5000)).toBe('-₩5,000')
  })

  it('정수가 아닌 금액은 거부한다', () => {
    expect(() => formatWon(100.5)).toThrow()
  })
})
