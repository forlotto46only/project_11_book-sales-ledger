import { formatWon } from '../lib/format'

/** 금액 표기. 음수는 빨간색 */
export function Money({ amount }: { amount: number }) {
  return <span className={amount < 0 ? 'num negative' : 'num'}>{formatWon(amount)}</span>
}

/** 수량 표기 (천 단위 쉼표, 음수 빨간색) */
export function Qty({ value, unit = '부' }: { value: number; unit?: string }) {
  return (
    <span className={value < 0 ? 'num negative' : 'num'}>
      {value.toLocaleString('ko-KR')}
      {unit}
    </span>
  )
}
