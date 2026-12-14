/**
 * 원 단위 정수 금액을 화면 표기용 문자열로 바꾼다.
 * 예: 1234567 → "₩1,234,567", -5000 → "-₩5,000"
 *
 * 금액은 항상 원 단위 정수로 다룬다(부동소수점 금지).
 * 정수가 아닌 값이 들어오면 계산 오류이므로 예외를 던진다.
 */
export function formatWon(amount: number): string {
  if (!Number.isSafeInteger(amount)) {
    throw new Error(`금액은 원 단위 정수여야 합니다: ${amount}`)
  }
  const sign = amount < 0 ? '-' : ''
  return `${sign}₩${Math.abs(amount).toLocaleString('ko-KR')}`
}
