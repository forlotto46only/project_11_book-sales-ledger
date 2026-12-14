import { describe, expect, it } from 'vitest'
import { ValidationError } from '../../domain/errors'
import { fxBooks, fxPartners, fxVouchers } from '../../domain/testFixtures'
import type { VoucherInput } from '../../domain/types'
import { createJsonRepositories, DEFAULT_STORAGE_KEY, type KeyValueStorage } from './jsonRepositories'

const seed = () => ({ books: fxBooks, partners: fxPartners, vouchers: fxVouchers })
const fixedNow = () => new Date('2026-03-02T01:00:00Z')

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

const shipment: VoucherInput = {
  kind: 'shipment',
  tradeType: 'firm',
  date: '2026-03-02',
  partnerId: 'PT001',
  lines: [{ bookId: 'BK0002', quantity: 4, listPrice: 15000, supplyRateBp: 6000 }],
}

describe('JSON 리포지토리: 도서·거래처', () => {
  it('검색 조건으로 거른다', async () => {
    const repos = createJsonRepositories(seed())
    expect(await repos.books.list({ query: '둘' })).toHaveLength(1)
    expect(await repos.books.list({ query: '9791199990029' })).toHaveLength(1)
    expect(await repos.partners.list({ tradeType: 'consignment' })).toEqual([fxPartners[1]])
  })

  it('새 도서에 다음 ID를 붙이고, ISBN이 틀리면 거부한다', async () => {
    const repos = createJsonRepositories(seed())
    const input = { isbn: '979-11-9999-003-6', title: '새 책', author: '가상 저자', listPrice: 20000, publishedOn: '2026-03-01', status: 'active' as const }
    expect((await repos.books.create(input)).id).toBe('BK0003')
    await expect(repos.books.create({ ...input, isbn: '979-11-9999-003-0' })).rejects.toBeInstanceOf(ValidationError)
  })

  it('거래처 공급률을 바꿀 수 있고 범위를 벗어나면 거부한다', async () => {
    const repos = createJsonRepositories(seed())
    expect((await repos.partners.update('PT001', { defaultSupplyRateBp: 6700 })).defaultSupplyRateBp).toBe(6700)
    await expect(repos.partners.update('PT001', { defaultSupplyRateBp: 0 })).rejects.toBeInstanceOf(ValidationError)
  })

  it('돌려준 객체를 고쳐도 저장된 데이터는 바뀌지 않는다', async () => {
    const repos = createJsonRepositories(seed())
    const book = (await repos.books.get('BK0001'))!
    book.listPrice = 1
    expect((await repos.books.get('BK0001'))!.listPrice).toBe(18000)
  })
})

describe('JSON 리포지토리: 전표', () => {
  it('목록은 날짜순이고 취소 전표는 기본으로 빠진다', async () => {
    const repos = createJsonRepositories(seed())
    const list = await repos.vouchers.list()
    expect(list.map((v) => v.date)).toEqual([...list.map((v) => v.date)].sort())
    expect(list.some((v) => v.status === 'void')).toBe(false)
    expect(await repos.vouchers.list({ includeVoid: true })).toHaveLength(fxVouchers.length)
    expect(await repos.vouchers.list({ bookId: 'BK0001', kind: 'return' })).toHaveLength(1)
  })

  it('저장할 때 ID·금액·상태·입력 시각을 채운다', async () => {
    const repos = createJsonRepositories(seed(), { now: fixedNow })
    const saved = await repos.vouchers.create(shipment)
    expect(saved).toMatchObject({
      id: 'VC-2026-00007',
      status: 'active',
      createdAt: '2026-03-02T01:00:00.000Z',
      lines: [{ amount: 36000 }],
    })
    expect((await repos.reports.summary({ from: '2026-03-01', to: '2026-03-31' })).firmSales).toBe(36000)
  })

  it('검증 실패 시 ValidationError를 던지고 저장하지 않는다', async () => {
    const repos = createJsonRepositories(seed())
    await expect(repos.vouchers.create({ ...shipment, lines: [] })).rejects.toBeInstanceOf(ValidationError)
    expect(await repos.vouchers.list({ includeVoid: true })).toHaveLength(fxVouchers.length)
  })

  it('취소하면 집계에서 빠지고 사유가 비고에 남는다', async () => {
    const repos = createJsonRepositories(seed())
    const saved = await repos.vouchers.create(shipment)
    const voided = await repos.vouchers.void(saved.id, '중복 입력')
    expect(voided).toMatchObject({ status: 'void', memo: '취소 사유: 중복 입력' })
    expect((await repos.reports.summary({ from: '2026-03-01', to: '2026-03-31' })).firmSales).toBe(0)
    await expect(repos.vouchers.void(saved.id)).rejects.toBeInstanceOf(ValidationError)
  })

  it('반품이 연결된 출고는 취소할 수 없다', async () => {
    const repos = createJsonRepositories(seed())
    await expect(repos.vouchers.void('VC-2026-00004')).rejects.toThrow('VC-2026-00005')
  })
})

describe('JSON 리포지토리: 집계', () => {
  it('도메인 집계 함수 결과를 돌려준다', async () => {
    const repos = createJsonRepositories(seed())
    const period = { from: '2026-01-01', to: '2026-12-31' }
    expect((await repos.reports.summary(period)).netSales).toBe(219300)
    expect(await repos.reports.monthly(period)).toHaveLength(12)
    expect(await repos.reports.byBook(period)).toHaveLength(2)
    expect(await repos.reports.byPartner(period)).toHaveLength(2)
    expect((await repos.reports.consignmentBalances('2026-12-31'))[0].remaining).toBe(5)
    expect(await repos.reports.returns({ ...period, tradeType: 'consignment' })).toHaveLength(1)
  })
})

describe('JSON 리포지토리: 저장소 보관과 초기화', () => {
  it('입력 내용을 저장소에 보관하고 다음 시작 때 불러온다', async () => {
    const storage = memoryStorage()
    await createJsonRepositories(seed(), { storage }).vouchers.create(shipment)
    expect(storage.data.has(DEFAULT_STORAGE_KEY)).toBe(true)
    const reopened = createJsonRepositories(seed(), { storage })
    expect(await reopened.vouchers.list({ includeVoid: true })).toHaveLength(fxVouchers.length + 1)
  })

  it('reset()은 원본 데이터로 되돌린다', async () => {
    const storage = memoryStorage()
    const repos = createJsonRepositories(seed(), { storage })
    await repos.vouchers.create(shipment)
    await repos.reset()
    expect(await repos.vouchers.list({ includeVoid: true })).toHaveLength(fxVouchers.length)
    expect(storage.data.has(DEFAULT_STORAGE_KEY)).toBe(false)
  })

  it('저장된 내용이 깨졌으면 원본으로 시작한다', async () => {
    const storage = memoryStorage()
    storage.setItem(DEFAULT_STORAGE_KEY, '{깨진 JSON')
    const repos = createJsonRepositories(seed(), { storage })
    expect(await repos.vouchers.list({ includeVoid: true })).toHaveLength(fxVouchers.length)
  })

  it('원본 데이터(seed)는 바뀌지 않는다', async () => {
    const data = seed()
    const repos = createJsonRepositories(data)
    await repos.vouchers.create(shipment)
    expect(data.vouchers).toHaveLength(fxVouchers.length)
  })
})
