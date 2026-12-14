import { describe, expect, it } from 'vitest'
import { isbn13CheckDigit, isValidIsbn13 } from './isbn'

describe('ISBN-13', () => {
  it('체크숫자를 계산한다', () => {
    // 널리 알려진 예시 번호 978-0-306-40615-7
    expect(isbn13CheckDigit('978030640615')).toBe(7)
    expect(isbn13CheckDigit('979-11-9999-001')).toBe(2)
  })

  it('하이픈과 상관없이 검증한다', () => {
    expect(isValidIsbn13('978-0-306-40615-7')).toBe(true)
    expect(isValidIsbn13('9780306406157')).toBe(true)
    expect(isValidIsbn13('978-0-306-40615-8')).toBe(false)
    expect(isValidIsbn13('12345')).toBe(false)
  })
})
