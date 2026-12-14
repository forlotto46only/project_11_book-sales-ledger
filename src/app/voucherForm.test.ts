import { describe, expect, it } from 'vitest'
import type { ConsignmentBalance, ReturnVoucher, ShipmentVoucher } from '../domain/types'
import {
  consignmentShortages,
  draftToInput,
  draftTotals,
  formatRateInput,
  lineErrors,
  parsePositiveInt,
  parseRatePercent,
  previewLineAmount,
  returnLinesFromOrigin,
  voidShortages,
  type LineDraft,
  type VoucherDraft,
} from './voucherForm'

const line = (patch: Partial<LineDraft> = {}): LineDraft => ({
  key: 'k1',
  bookId: 'BK0001',
  quantity: '10',
  listPrice: '15000',
  supplyRate: '65',
  ...patch,
})

const draft = (patch: Partial<VoucherDraft> = {}): VoucherDraft => ({
  kind: 'shipment',
  date: '2026-12-14',
  partnerId: 'PT001',
  tradeType: 'firm',
  memo: '',
  originVoucherId: '',
  settlementFrom: '2026-11-01',
  settlementTo: '2026-11-30',
  lines: [line()],
  ...patch,
})

describe('입력값 해석', () => {
  it('공급률 %를 만분율 정수로 (부동소수점 없이)', () => {
    expect(parseRatePercent('65')).toBe(6500)
    expect(parseRatePercent('65.5')).toBe(6550)
    expect(parseRatePercent('65.25')).toBe(6525)
    expect(parseRatePercent('0.01')).toBe(1)
    expect(parseRatePercent('100')).toBe(10000)
    expect(parseRatePercent('100.01')).toBeUndefined()
    expect(parseRatePercent('0')).toBeUndefined()
    expect(parseRatePercent('65.255')).toBeUndefined()
    expect(parseRatePercent('abc')).toBeUndefined()
  })

  it('만분율을 입력칸 문자열로', () => {
    expect(formatRateInput(6500)).toBe('65')
    expect(formatRateInput(6550)).toBe('65.5')
    expect(formatRateInput(6525)).toBe('65.25')
    expect(formatRateInput(6505)).toBe('65.05')
    for (const bp of [1, 6505, 6550, 10000]) expect(parseRatePercent(formatRateInput(bp))).toBe(bp)
  })

  it('수량은 1 이상의 정수, 쉼표 허용', () => {
    expect(parsePositiveInt('1,200')).toBe(1200)
    expect(parsePositiveInt('0')).toBeUndefined()
    expect(parsePositiveInt('-3')).toBeUndefined()
    expect(parsePositiveInt('1.5')).toBeUndefined()
  })
})

describe('줄 금액 미리보기', () => {
  it('정가 × 공급률 × 수량, 원 미만 버림', () => {
    // 15,000 × 65% × 10 = 97,500
    expect(previewLineAmount('shipment', line())).toBe(97_500)
    // 12,345 × 65.5% × 3 = 24,257.925 → 24,257
    expect(previewLineAmount('shipment', line({ listPrice: '12345', supplyRate: '65.5', quantity: '3' }))).toBe(24_257)
  })

  it('반품은 음수', () => {
    expect(previewLineAmount('return', line())).toBe(-97_500)
  })

  it('덜 채운 줄은 계산하지 않는다', () => {
    expect(previewLineAmount('shipment', line({ quantity: '' }))).toBeUndefined()
  })

  it('합계', () => {
    expect(draftTotals(draft({ kind: 'return', lines: [line(), line({ key: 'k2', quantity: '2' })] }))).toEqual({
      quantity: -12,
      amount: -97_500 - 19_500,
    })
  })
})

describe('draftToInput', () => {
  it('출고 전표', () => {
    expect(draftToInput(draft({ memo: ' 신간 ' })).input).toEqual({
      kind: 'shipment',
      tradeType: 'firm',
      date: '2026-12-14',
      partnerId: 'PT001',
      memo: '신간',
      lines: [{ bookId: 'BK0001', quantity: 10, listPrice: 15000, supplyRateBp: 6500 }],
    })
  })

  it('반품은 수량을 음수로 바꾸고 원 출고를 연결한다', () => {
    const result = draftToInput(
      draft({
        kind: 'return',
        tradeType: 'consignment',
        originVoucherId: 'VC-2026-00001',
        lines: [line({ originLineIndex: 0, limit: 20 }), line({ key: 'k2', quantity: '', originLineIndex: 1, limit: 5 })],
      }),
    )
    expect(result.input).toEqual({
      kind: 'return',
      tradeType: 'consignment',
      originVoucherId: 'VC-2026-00001',
      date: '2026-12-14',
      partnerId: 'PT001',
      lines: [{ bookId: 'BK0001', quantity: -10, listPrice: 15000, supplyRateBp: 6500, originLineIndex: 0 }],
    })
  })

  it('위탁 정산은 정산 기간을 넣는다', () => {
    const result = draftToInput(draft({ kind: 'settlement', tradeType: 'consignment' }))
    expect(result.input).toMatchObject({
      kind: 'settlement',
      tradeType: 'consignment',
      settlementPeriod: { from: '2026-11-01', to: '2026-11-30' },
    })
  })

  it('오류를 머리와 줄로 나눠 돌려준다', () => {
    const result = draftToInput(
      draft({
        kind: 'settlement',
        partnerId: '',
        tradeType: 'firm',
        settlementFrom: '2026-12-01',
        settlementTo: '2026-11-01',
        lines: [line({ bookId: '', supplyRate: '120' })],
      }),
    )
    expect(result.input).toBeUndefined()
    expect(result.errors).toEqual([
      '거래처를 고르세요',
      '위탁 정산은 위탁 거래만 할 수 있습니다',
      '정산 대상 기간을 확인하세요',
    ])
    expect(result.lineErrors.k1).toEqual(['도서를 고르세요', '공급률은 0.01~100 사이 (소수 둘째 자리까지)'])
  })

  it('수량을 입력한 줄이 없으면 오류', () => {
    expect(draftToInput(draft({ lines: [line({ quantity: '', limit: 5 })] })).errors).toContain(
      '수량을 입력한 줄이 1개 이상 있어야 합니다',
    )
    // 직접 추가한 빈 줄은 줄 오류
    expect(draftToInput(draft({ lines: [line(), line({ key: 'k2', quantity: '' })] })).lineErrors.k2).toEqual([
      '수량은 1 이상의 정수',
    ])
  })

  it('원 출고 반품은 반품 가능 수량을 넘으면 줄 오류', () => {
    expect(lineErrors(line({ quantity: '21', originLineIndex: 0, limit: 20 }))).toEqual(['반품 가능 수량 20부를 넘습니다'])
    expect(lineErrors(line({ quantity: '20', originLineIndex: 0, limit: 20 }))).toEqual([])
  })
})

const balance = (bookId: string, remaining: number): ConsignmentBalance => ({
  partnerId: 'PT001',
  bookId,
  shipped: remaining,
  returned: 0,
  settled: 0,
  remaining,
  remainingListValue: 0,
  remainingSupplyValue: 0,
})

describe('consignmentShortages (위탁 잔량 음수 경고)', () => {
  it('정산 수량이 잔량보다 많으면 경고', () => {
    const lines = [line({ quantity: '8' }), line({ key: 'k2', bookId: 'BK0002', quantity: '3' })]
    expect(
      consignmentShortages({ kind: 'settlement', tradeType: 'consignment', lines }, [balance('BK0001', 5), balance('BK0002', 3)]),
    ).toEqual([{ bookId: 'BK0001', before: 5, change: -8, after: -3 }])
  })

  it('목록에 없는 도서는 잔량 0으로 본다', () => {
    expect(consignmentShortages({ kind: 'return', tradeType: 'consignment', lines: [line({ quantity: '1' })] }, [])).toEqual([
      { bookId: 'BK0001', before: 0, change: -1, after: -1 },
    ])
  })

  it('같은 도서 여러 줄은 합쳐서 본다', () => {
    const lines = [line({ quantity: '3' }), line({ key: 'k2', quantity: '3' })]
    expect(consignmentShortages({ kind: 'return', tradeType: 'consignment', lines }, [balance('BK0001', 5)])).toHaveLength(1)
  })

  it('현매와 출고는 경고하지 않는다', () => {
    expect(consignmentShortages({ kind: 'return', tradeType: 'firm', lines: [line()] }, [])).toEqual([])
    expect(consignmentShortages({ kind: 'shipment', tradeType: 'consignment', lines: [line()] }, [])).toEqual([])
  })
})

describe('returnLinesFromOrigin', () => {
  const origin: ShipmentVoucher = {
    id: 'VC-2026-00001',
    kind: 'shipment',
    tradeType: 'consignment',
    date: '2026-03-01',
    partnerId: 'PT001',
    status: 'active',
    createdAt: '2026-03-01T00:00:00Z',
    lines: [
      { bookId: 'BK0001', quantity: 20, listPrice: 15000, supplyRateBp: 6550, amount: 196_500 },
      { bookId: 'BK0002', quantity: 10, listPrice: 18000, supplyRateBp: 6500, amount: 117_000 },
    ],
  }
  const prevReturn = (quantity: number, status: 'active' | 'void' = 'active'): ReturnVoucher => ({
    id: `R${quantity}${status}`,
    kind: 'return',
    tradeType: 'consignment',
    originVoucherId: origin.id,
    date: '2026-04-01',
    partnerId: 'PT001',
    status,
    createdAt: '2026-04-01T00:00:00Z',
    lines: [{ bookId: 'BK0001', quantity: -quantity, listPrice: 15000, supplyRateBp: 6550, amount: 0 }],
  })

  it('원 출고 줄을 불러오고 이전 반품(취소 제외)을 뺀 반품 가능 수량을 붙인다', () => {
    let n = 0
    const lines = returnLinesFromOrigin(origin, [prevReturn(5), prevReturn(7, 'void')], () => `k${++n}`)
    expect(lines).toEqual([
      { key: 'k1', bookId: 'BK0001', quantity: '', listPrice: '15000', supplyRate: '65.5', originLineIndex: 0, limit: 15 },
      { key: 'k2', bookId: 'BK0002', quantity: '', listPrice: '18000', supplyRate: '65', originLineIndex: 1, limit: 10 },
    ])
  })
})

describe('화면 경고와 도메인 검증 규칙이 같은 결과를 낸다', () => {
  it('리포지토리 잔량으로 계산한 경고 ↔ checkVoucherInput 경고', async () => {
    const { createJsonRepositories } = await import('../data/json/jsonRepositories')
    const { checkVoucherInput } = await import('../domain/voucherValidation')
    const { fxBooks, fxPartners, fxVouchers } = await import('../domain/testFixtures')
    const repos = createJsonRepositories({ books: fxBooks, partners: fxPartners, vouchers: fxVouchers })
    // PT003·BK0001 잔량 5부 (2026-03-01 기준)
    for (const qty of [4, 5, 6, 9]) {
      const d = draft({ kind: 'settlement', tradeType: 'consignment', partnerId: 'PT003', date: '2026-03-01', lines: [line({ quantity: String(qty), listPrice: '18000', supplyRate: '60' })] })
      const balances = await repos.reports.consignmentBalances(d.date, d.partnerId)
      const screen = consignmentShortages(d, balances)
      const domain = checkVoucherInput(draftToInput(d).input!, { books: fxBooks, partners: fxPartners, vouchers: fxVouchers })
      expect(domain.errors).toEqual([])
      expect(screen.length).toBe(domain.warnings.length)
      expect(screen.length).toBe(qty > 5 ? 1 : 0)
    }
  })
})

describe('voidShortages (위탁 출고 취소 시 잔량 음수 경고)', () => {
  const shipment = (patch: Partial<ShipmentVoucher> = {}): ShipmentVoucher => ({
    id: 'VC-2026-00010',
    kind: 'shipment',
    tradeType: 'consignment',
    date: '2026-01-05',
    partnerId: 'PT001',
    status: 'active',
    createdAt: '2026-01-05T10:00:00+09:00',
    lines: [
      { bookId: 'BK0001', quantity: 20, listPrice: 18000, supplyRateBp: 6000, amount: 216000 },
      { bookId: 'BK0002', quantity: 3, listPrice: 15000, supplyRateBp: 6000, amount: 27000 },
    ],
    ...patch,
  })

  it('이미 정산된 수량이 있어 취소 후 잔량이 음수가 되는 도서만 알린다', () => {
    // BK0001: 20부 출고 중 15부 정산 → 잔량 5, 취소하면 -15
    // BK0002: 3부 출고, 잔량 3 → 취소하면 0 (경고 없음)
    expect(voidShortages(shipment(), [balance('BK0001', 5), balance('BK0002', 3)])).toEqual([
      { bookId: 'BK0001', before: 5, change: -20, after: -15 },
    ])
  })

  it('잔량 목록에 없는 도서는 잔량 0으로 본다', () => {
    expect(voidShortages(shipment(), [balance('BK0001', 20)])).toEqual([
      { bookId: 'BK0002', before: 0, change: -3, after: -3 },
    ])
  })

  it('같은 도서가 여러 줄이면 합쳐서 본다', () => {
    const v = shipment({
      lines: [
        { bookId: 'BK0001', quantity: 4, listPrice: 18000, supplyRateBp: 6000, amount: 43200 },
        { bookId: 'BK0001', quantity: 4, listPrice: 18000, supplyRateBp: 6000, amount: 43200 },
      ],
    })
    expect(voidShortages(v, [balance('BK0001', 7)])).toEqual([{ bookId: 'BK0001', before: 7, change: -8, after: -1 }])
    expect(voidShortages(v, [balance('BK0001', 8)])).toEqual([])
  })

  it('다른 거래처의 잔량은 쓰지 않는다', () => {
    const other = { ...balance('BK0001', 100), partnerId: 'PT003' }
    expect(voidShortages(shipment(), [other, balance('BK0002', 3)])).toHaveLength(1)
  })

  it('현매 출고, 취소된 전표는 경고 대상이 아니다', () => {
    expect(voidShortages(shipment({ tradeType: 'firm' }), [])).toEqual([])
    expect(voidShortages(shipment({ status: 'void' }), [])).toEqual([])
  })

  it('반품·정산 전표 취소는 잔량을 늘리므로 경고하지 않는다', () => {
    const settlement = {
      ...shipment(),
      kind: 'settlement' as const,
      tradeType: 'consignment' as const,
      settlementPeriod: { from: '2026-01-01', to: '2026-01-31' },
    }
    expect(voidShortages(settlement, [])).toEqual([])
  })
})
