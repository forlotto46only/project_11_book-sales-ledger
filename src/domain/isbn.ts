/**
 * ISBN-13 체크숫자 계산과 검증.
 * 가상 데이터 생성과 도서 입력 검증에 쓴다.
 */

function digitsOf(isbn: string): string {
  return isbn.replace(/-/g, '')
}

/** 앞 12자리로 ISBN-13 체크숫자를 계산한다 */
export function isbn13CheckDigit(first12: string): number {
  const digits = digitsOf(first12)
  if (!/^\d{12}$/.test(digits)) {
    throw new Error(`ISBN 앞 12자리가 아닙니다: ${first12}`)
  }
  let sum = 0
  for (let i = 0; i < 12; i++) {
    sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3)
  }
  return (10 - (sum % 10)) % 10
}

/** 하이픈을 무시하고 ISBN-13 체크숫자가 맞는지 확인한다 */
export function isValidIsbn13(isbn: string): boolean {
  const digits = digitsOf(isbn)
  if (!/^\d{13}$/.test(digits)) return false
  return isbn13CheckDigit(digits.slice(0, 12)) === Number(digits[12])
}
