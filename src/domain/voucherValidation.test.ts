import { describe, expect, it } from 'vitest'
import type { VoucherInput } from './types'
import { checkVoucherInput, isIsoDate, withAmounts } from './voucherValidation'
import { fxBooks, fxPartners, fxVouchers } from './testFixtures'

const ctx = { vouchers: fxVouchers, partners: fxPartners, books: fxBooks }

const firmShipment: VoucherInput = {
  kind: 'shipment',
  tradeType: 'firm',
  date: '2026-03-02',
  partnerId: 'PT001',
  lines: [{ bookId: 'BK0002', quantity: 5, listPrice: 15000, supplyRateBp: 6500 }],
}

function firmReturn(quantity: number, originLineIndex = 0): Extract<VoucherInput, { kind: 'return' }> {
  return {
    kind: 'return',
    tradeType: 'firm',
    date: '2026-03-02',
    partnerId: 'PT001',
    originVoucherId: 'VC-2026-00004',
    lines: [{ bookId: 'BK0002', quantity, listPrice: 15000, supplyRateBp: 6500, originLineIndex }],
  }
}

describe('checkVoucherInput', () => {
  it('정상 출고는 통과한다', () => {
    expect(checkVoucherInput(firmShipment, ctx)).toEqual({ errors: [], warnings: [] })
  })

  it('줄이 없거나 수량 부호가 틀리면 오류', () => {
    expect(checkVoucherInput({ ...firmShipment, lines: [] }, ctx).errors).toHaveLength(1)
    expect(checkVoucherInput({ ...firmShipment, lines: [{ ...firmShipment.lines[0], quantity: -1 }] }, ctx).errors).toHaveLength(1)
    expect(checkVoucherInput({ ...firmShipment, lines: [{ ...firmShipment.lines[0], quantity: 0 }] }, ctx).errors).toHaveLength(1)
    expect(checkVoucherInput(firmReturn(1), ctx).errors).toContain('1번째 줄: 반품 수량은 음수여야 합니다')
  })

  it('정가·공급률은 정수, 공급률은 1~10000', () => {
    const bad = { ...firmShipment, lines: [{ ...firmShipment.lines[0], listPrice: 100.5, supplyRateBp: 10001 }] }
    expect(checkVoucherInput(bad, ctx).errors).toHaveLength(2)
  })

  it('없는 거래처·도서, 잘못된 날짜는 오류', () => {
    const bad = { ...firmShipment, partnerId: 'PT999', date: '2026-02-30', lines: [{ ...firmShipment.lines[0], bookId: 'BK9999' }] }
    expect(checkVoucherInput(bad, ctx).errors).toHaveLength(3)
  })

  it('정산 전표는 위탁만 허용한다', () => {
    const settlement = {
      kind: 'settlement',
      tradeType: 'firm',
      date: '2026-03-31',
      partnerId: 'PT003',
      settlementPeriod: { from: '2026-03-01', to: '2026-03-31' },
      lines: [{ bookId: 'BK0001', quantity: 1, listPrice: 18000, supplyRateBp: 6000 }],
    } as unknown as VoucherInput
    expect(checkVoucherInput(settlement, ctx).errors).toContain('위탁 정산 전표의 거래 방식은 위탁이어야 합니다')
  })

  describe('반품과 원 출고 연결', () => {
    it('이전 반품을 합쳐 원 출고 수량까지 허용한다', () => {
      // 원 출고 10부, 이미 2부 반품 → 8부까지 가능
      expect(checkVoucherInput(firmReturn(-8), ctx).errors).toEqual([])
      expect(checkVoucherInput(firmReturn(-9), ctx).errors).toEqual(['BK0002: 반품 누계 11부가 원 출고 수량 10부를 넘습니다'])
    })

    it('거래처·거래 방식이 다르면 오류', () => {
      expect(checkVoucherInput({ ...firmReturn(-1), partnerId: 'PT003' }, ctx).errors).toContain('원 출고 전표의 거래처가 다릅니다')
      expect(checkVoucherInput({ ...firmReturn(-1), tradeType: 'consignment' }, ctx).errors).toContain('원 출고 전표의 거래 방식이 다릅니다')
    })

    it('원 전표가 없거나 출고가 아니면 오류', () => {
      expect(checkVoucherInput({ ...firmReturn(-1), originVoucherId: 'VC-2026-99999' }, ctx).errors).toHaveLength(1)
      expect(checkVoucherInput({ ...firmReturn(-1), originVoucherId: 'VC-2026-00005' }, ctx).errors).toEqual(['원 전표가 출고 전표가 아닙니다: VC-2026-00005'])
    })

    it('원 출고 줄 번호의 도서가 다르면 오류', () => {
      expect(checkVoucherInput(firmReturn(-1, 1), ctx).errors).toHaveLength(1)
    })

    it('원 출고일보다 빠른 반품은 오류', () => {
      expect(checkVoucherInput({ ...firmReturn(-1), date: '2026-01-19' }, ctx).errors).toContain('반품일이 원 출고일보다 빠릅니다')
    })
  })

  it('위탁 잔량이 음수가 되면 경고만 한다', () => {
    // PT003 BK0001 잔량 5부
    const settle = (quantity: number): VoucherInput => ({
      kind: 'settlement',
      tradeType: 'consignment',
      date: '2026-03-31',
      partnerId: 'PT003',
      settlementPeriod: { from: '2026-03-01', to: '2026-03-31' },
      lines: [{ bookId: 'BK0001', quantity, listPrice: 18000, supplyRateBp: 6000 }],
    })
    expect(checkVoucherInput(settle(5), ctx)).toEqual({ errors: [], warnings: [] })
    const result = checkVoucherInput(settle(6), ctx)
    expect(result.errors).toEqual([])
    expect(result.warnings).toHaveLength(1)
  })
})

describe('withAmounts / isIsoDate', () => {
  it('입력 줄에 금액을 채운다', () => {
    expect(withAmounts(firmShipment.lines)[0].amount).toBe(48750)
  })

  it('달력에 없는 날짜를 거른다', () => {
    expect(isIsoDate('2026-02-28')).toBe(true)
    expect(isIsoDate('2026-02-29')).toBe(false)
    expect(isIsoDate('2026-2-1')).toBe(false)
  })
})
