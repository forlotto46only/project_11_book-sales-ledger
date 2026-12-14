import { describe, expect, it } from 'vitest'
import {
  consignmentBalances,
  findReturns,
  monthlySummary,
  monthsBetween,
  remainingSupplyValue,
  salesSummary,
  summaryByBook,
  summaryByPartner,
} from './report'
import { fxBooks, fxPartners, fxVouchers, line } from './testFixtures'
import type { Voucher } from './types'

const YEAR = { from: '2026-01-01', to: '2026-12-31' }

describe('salesSummary (매출 인식)', () => {
  it('현매 매출, 위탁 정산 매출, 위탁 수량을 구분한다', () => {
    expect(salesSummary(fxVouchers, YEAR)).toEqual({
      firmSales: 97500 + 11700 - 19500,
      firmReturns: -19500,
      settledSales: 129600,
      netSales: 89700 + 129600,
      consignmentShipped: 20,
      consignmentReturned: -3,
    })
  })

  it('위탁 출고·반품은 매출에 들어가지 않는다', () => {
    const s = salesSummary(fxVouchers, { ...YEAR, partnerId: 'PT003', to: '2026-02-27' })
    expect(s.netSales).toBe(0)
    expect(s.consignmentShipped).toBe(20)
    expect(s.consignmentReturned).toBe(-3)
  })

  it('취소 전표는 빠진다', () => {
    const s = salesSummary(fxVouchers, { from: '2026-02-20', to: '2026-02-20' })
    expect(s.firmSales).toBe(0)
  })

  it('기간 경계(시작·끝 날짜)를 포함한다', () => {
    expect(salesSummary(fxVouchers, { from: '2026-02-28', to: '2026-02-28' }).settledSales).toBe(129600)
  })

  it('도서 조건은 줄 단위로 거른다', () => {
    const s = salesSummary(fxVouchers, { ...YEAR, bookId: 'BK0001' })
    expect(s.firmSales).toBe(11700)
    expect(s.settledSales).toBe(129600)
  })
})

describe('기간·도서·거래처별 집계', () => {
  it('monthsBetween은 해를 넘겨도 모든 달을 돌려준다', () => {
    expect(monthsBetween('2025-11-15', '2026-02-01')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
  })

  it('월별 집계는 거래가 없는 달도 0으로 채운다', () => {
    const rows = monthlySummary(fxVouchers, { from: '2026-01-01', to: '2026-03-31' })
    expect(rows.map((r) => r.month)).toEqual(['2026-01', '2026-02', '2026-03'])
    expect(rows[0].firmSales).toBe(109200)
    expect(rows[1].firmSales).toBe(-19500)
    expect(rows[1].settledSales).toBe(129600)
    expect(rows[2].netSales).toBe(0)
  })

  it('도서별·거래처별 합계는 전체 합계와 같다', () => {
    const total = salesSummary(fxVouchers, YEAR)
    const byBook = summaryByBook(fxVouchers, YEAR)
    const byPartner = summaryByPartner(fxVouchers, YEAR)
    expect(byBook.map((r) => r.bookId)).toEqual(['BK0001', 'BK0002'])
    expect(byPartner.map((r) => r.partnerId)).toEqual(['PT001', 'PT003'])
    for (const rows of [byBook, byPartner]) {
      expect(rows.reduce((sum, r) => sum + r.netSales, 0)).toBe(total.netSales)
    }
  })
})

describe('consignmentBalances (미정산 위탁 잔량)', () => {
  it('출고 + 반품 − 정산으로 잔량을 구한다', () => {
    expect(consignmentBalances(fxVouchers, fxBooks, fxPartners, '2026-12-31')).toEqual([
      {
        partnerId: 'PT003',
        bookId: 'BK0001',
        shipped: 20,
        returned: -3,
        settled: 12,
        remaining: 5,
        remainingListValue: 90000,
        remainingSupplyValue: 54000,
      },
    ])
  })

  it('공급가 금액은 남은 출고 묶음의 공급률로 계산한다 (선입선출)', () => {
    const at = (date: string) => `${date}T10:00:00+09:00`
    const vs: Voucher[] = [
      { id: 'S1', kind: 'shipment', tradeType: 'consignment', date: '2026-01-01', partnerId: 'PT003', status: 'active', createdAt: at('2026-01-01'), lines: [line('BK0001', 10, 18000, 6500)] },
      { id: 'S2', kind: 'shipment', tradeType: 'consignment', date: '2026-02-01', partnerId: 'PT003', status: 'active', createdAt: at('2026-02-01'), lines: [line('BK0001', 10, 18000, 5500)] },
      { id: 'T1', kind: 'settlement', tradeType: 'consignment', date: '2026-03-01', partnerId: 'PT003', settlementPeriod: { from: '2026-02-01', to: '2026-02-28' }, status: 'active', createdAt: at('2026-03-01'), lines: [line('BK0001', 4, 18000, 6500)] },
    ]
    const [row] = consignmentBalances(vs, fxBooks, fxPartners, '2026-12-31')
    expect(row.remaining).toBe(16)
    // 65% 묶음 6부 + 55% 묶음 10부 (거래처 기본 60%가 아니라)
    expect(row.remainingSupplyValue).toBe(70200 + 99000)
  })

  it('기준일 이후 전표는 반영하지 않는다', () => {
    const [row] = consignmentBalances(fxVouchers, fxBooks, fxPartners, '2026-02-10')
    expect(row.remaining).toBe(17)
  })

  it('현매 거래는 위탁 잔량에 들어가지 않는다', () => {
    expect(consignmentBalances(fxVouchers, fxBooks, fxPartners, '2026-12-31', 'PT001')).toEqual([])
  })
})

describe('remainingSupplyValue (미정산 공급가)', () => {
  const lot = (supplyRateBp: number, remaining: number) => ({ voucherId: 'S', lineIndex: 0, date: '2026-01-01', supplyRateBp, remaining })

  it('묶음 공급률별로 원 미만을 버리고 더한다', () => {
    // 9,999 × 65.55% × 3 = 19,663.0335 → 19,663 / 9,999 × 50% × 1 = 4,999.5 → 4,999
    expect(remainingSupplyValue(9999, 6000, 4, [lot(6555, 3), lot(5000, 5)])).toBe(19663 + 4999)
  })

  it('묶음으로 설명되지 않는 수량은 거래처 기본 공급률로 계산한다', () => {
    expect(remainingSupplyValue(10000, 6000, 5, [lot(5000, 2)])).toBe(10000 + 18000)
    expect(remainingSupplyValue(10000, 6000, 3, [])).toBe(18000)
  })

  it('잔량이 음수면 기본 공급률로 음수 금액을 낸다', () => {
    expect(remainingSupplyValue(10000, 6000, -2, [lot(5000, 5)])).toBe(-12000)
  })
})

describe('findReturns', () => {
  it('반품 전표만 거래 방식별로 찾는다', () => {
    expect(findReturns(fxVouchers, YEAR).map((v) => v.id)).toEqual(['VC-2026-00002', 'VC-2026-00005'])
    expect(findReturns(fxVouchers, { ...YEAR, tradeType: 'firm' }).map((v) => v.id)).toEqual(['VC-2026-00005'])
    expect(findReturns(fxVouchers, { ...YEAR, bookId: 'BK0001' }).map((v) => v.id)).toEqual(['VC-2026-00002'])
  })
})
