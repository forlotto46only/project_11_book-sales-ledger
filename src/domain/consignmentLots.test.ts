import { describe, expect, it } from 'vitest'
import { consignmentBalances } from './report'
import { consignmentLots, lotsByRate } from './consignmentLots'
import { fxBooks, fxPartners, fxVouchers, line } from './testFixtures'
import type { Voucher } from './types'

const at = (date: string) => `${date}T10:00:00+09:00`
const ship = (id: string, date: string, lines: Voucher['lines'], partnerId = 'PT003'): Voucher => ({
  id, kind: 'shipment', tradeType: 'consignment', date, partnerId, status: 'active', createdAt: at(date), lines,
})
const settle = (id: string, date: string, lines: Voucher['lines']): Voucher => ({
  id, kind: 'settlement', tradeType: 'consignment', date, partnerId: 'PT003',
  settlementPeriod: { from: date, to: date }, status: 'active', createdAt: at(date), lines,
})
const ret = (id: string, date: string, lines: Voucher['lines'], originVoucherId?: string): Voucher => ({
  id, kind: 'return', tradeType: 'consignment', date, partnerId: 'PT003', status: 'active', createdAt: at(date), lines,
  ...(originVoucherId ? { originVoucherId } : {}),
})

const remainingOf = (vouchers: Voucher[], asOf = '2026-12-31') =>
  [...consignmentLots(vouchers, 'PT003', asOf).get('BK0001') ?? []].map((l) => [l.voucherId, l.supplyRateBp, l.remaining])

describe('consignmentLots (출고 공급률별 잔량, 선입선출)', () => {
  it('설계 문서 예시: 20부 출고 − 반품 3 − 정산 12 = 60% 묶음 5부', () => {
    expect(remainingOf(fxVouchers)).toEqual([['VC-2026-00001', 6000, 5]])
  })

  it('정산은 가장 먼저 출고된 묶음부터 뺀다', () => {
    const vs = [
      ship('S1', '2026-01-01', [line('BK0001', 10, 18000, 6000)]),
      ship('S2', '2026-02-01', [line('BK0001', 10, 18000, 5500)]),
      settle('T1', '2026-03-01', [line('BK0001', 12, 18000, 6000)]),
    ]
    expect(remainingOf(vs)).toEqual([['S2', 5500, 8]])
  })

  it('원 출고가 연결된 반품은 그 출고에서 뺀다', () => {
    const vs = [
      ship('S1', '2026-01-01', [line('BK0001', 10, 18000, 6000)]),
      ship('S2', '2026-02-01', [line('BK0001', 10, 18000, 5500)]),
      ret('R1', '2026-02-10', [line('BK0001', -4, 18000, 5500, 0)], 'S2'),
    ]
    expect(remainingOf(vs)).toEqual([
      ['S1', 6000, 10],
      ['S2', 5500, 6],
    ])
  })

  it('원 출고가 없는 반품은 선입선출로 뺀다', () => {
    const vs = [
      ship('S1', '2026-01-01', [line('BK0001', 3, 18000, 6000)]),
      ship('S2', '2026-02-01', [line('BK0001', 10, 18000, 5500)]),
      ret('R1', '2026-02-10', [line('BK0001', -5, 18000, 6000)]),
    ]
    expect(remainingOf(vs)).toEqual([['S2', 5500, 8]])
  })

  it('기준일 이후·취소·다른 거래처 전표는 보지 않는다', () => {
    const vs = [
      ship('S1', '2026-01-01', [line('BK0001', 10, 18000, 6000)]),
      ship('S2', '2026-05-01', [line('BK0001', 10, 18000, 5500)]),
      { ...settle('T1', '2026-02-01', [line('BK0001', 10, 18000, 6000)]), status: 'void' as const },
      ship('S3', '2026-01-02', [line('BK0001', 7, 18000, 5000)], 'PT001'),
    ]
    expect(remainingOf(vs, '2026-04-30')).toEqual([['S1', 6000, 10]])
  })

  it('모두 정산되면 목록에서 빠진다', () => {
    const vs = [ship('S1', '2026-01-01', [line('BK0001', 5, 18000, 6000)]), settle('T1', '2026-02-01', [line('BK0001', 5, 18000, 6000)])]
    expect(consignmentLots(vs, 'PT003', '2026-12-31').has('BK0001')).toBe(false)
  })

  it('묶음 잔량 합계는 consignmentBalances의 잔량과 같다 (잔량이 양수일 때)', () => {
    const vs = [
      ...fxVouchers,
      ship('S2', '2026-03-01', [line('BK0001', 8, 18000, 5500), line('BK0002', 4, 15000, 6000)]),
      settle('T2', '2026-04-01', [line('BK0001', 6, 18000, 6000)]),
    ]
    const lots = consignmentLots(vs, 'PT003', '2026-12-31')
    for (const b of consignmentBalances(vs, fxBooks, fxPartners, '2026-12-31', 'PT003')) {
      expect((lots.get(b.bookId) ?? []).reduce((s, l) => s + l.remaining, 0)).toBe(b.remaining)
    }
  })

  it('lotsByRate: 공급률별로 합친다', () => {
    expect(
      lotsByRate([
        { voucherId: 'a', lineIndex: 0, date: '2026-01-01', supplyRateBp: 6000, remaining: 2 },
        { voucherId: 'b', lineIndex: 0, date: '2026-02-01', supplyRateBp: 5500, remaining: 3 },
        { voucherId: 'c', lineIndex: 0, date: '2026-03-01', supplyRateBp: 6000, remaining: 4 },
      ]),
    ).toEqual([
      { supplyRateBp: 6000, quantity: 6 },
      { supplyRateBp: 5500, quantity: 3 },
    ])
  })
})
