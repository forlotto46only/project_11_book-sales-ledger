// 생성 스크립트(scripts/)에서도 불러오므로 다른 모듈에 의존하지 않는다.
/** 공급률 만분율의 분모 (10000 = 100%) */
export const RATE_BP_DENOMINATOR = 10000

/**
 * 전표 줄 금액 = 정가 × 공급률 × 수량.
 * 금액 계산과 반올림(원 미만 버림)은 이 함수 한곳에서만 정의한다.
 * 음수 수량(반품)은 0 방향으로 버림해 출고와 대칭이 되게 한다.
 */
export function calcLineAmount(listPrice: number, supplyRateBp: number, quantity: number): number {
  for (const [name, value] of [
    ['정가', listPrice],
    ['공급률', supplyRateBp],
    ['수량', quantity],
  ] as const) {
    if (!Number.isSafeInteger(value)) {
      throw new Error(`${name}은(는) 정수여야 합니다: ${value}`)
    }
  }
  const raw = listPrice * supplyRateBp * quantity
  if (!Number.isSafeInteger(raw)) {
    throw new Error(`금액 계산 범위를 벗어났습니다: ${listPrice} × ${supplyRateBp} × ${quantity}`)
  }
  // 정수끼리 나눈 몫을 버림한다. raw가 정수이므로 Math.trunc 결과는 정확하다.
  const result = Math.trunc(raw / RATE_BP_DENOMINATOR)
  return result === 0 ? 0 : result // -0 방지
}

/** 공급률 만분율을 "65.00%" 형태로 표기한다 */
export function formatRateBp(rateBp: number): string {
  const whole = Math.trunc(rateBp / 100)
  const frac = Math.abs(rateBp % 100)
  return `${whole}.${String(frac).padStart(2, '0')}%`
}
