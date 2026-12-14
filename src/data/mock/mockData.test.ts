/**
 * 생성된 JSON 가상 데이터가 프로젝트 기준과 업무 규칙을 지키는지 확인한다.
 * 데이터를 다시 만들면(npm run generate:mock) 이 테스트로 검증한다.
 */
import { describe, expect, it } from 'vitest'
import { consignmentBalances, consignmentQuantities, monthsBetween, salesSummary, summaryByPartner } from '../../domain/report'
import type { Voucher } from '../../domain/types'
import { loadMockDataset } from '../json/dataset'

const { books, partners, vouchers } = await loadMockDataset()
const active = vouchers.filter((v) => v.status === 'active')
const PERIOD = { from: '2025-12-01', to: '2026-11-30' }

describe('가상 데이터 기준', () => {
  it('도서 약 50종, 거래처 약 20곳', () => {
    expect(books.length).toBe(50)
    expect(partners.length).toBe(20)
  })

  it('ISBN은 가상 접두 979-11-9999 를 쓴다', () => {
    for (const b of books) expect(b.isbn.startsWith('979-11-9999-')).toBe(true)
  })

  it('거래처는 서점·온라인·도매, 위탁·현매가 섞여 있다', () => {
    expect(new Set(partners.map((p) => p.channel))).toEqual(new Set(['bookstore', 'online', 'wholesaler']))
    const consignment = partners.filter((p) => p.defaultTradeType === 'consignment').length
    expect(consignment).toBeGreaterThanOrEqual(8)
    expect(consignment).toBeLessThanOrEqual(12)
  })

  it('최근 1년(2025-12 ~ 2026-11) 매달 출고·반품·정산이 있다', () => {
    for (const v of vouchers) expect(v.date >= PERIOD.from && v.date <= PERIOD.to).toBe(true)
    const kindsByMonth = new Map<string, Set<string>>()
    for (const v of active) {
      const m = v.date.slice(0, 7)
      kindsByMonth.set(m, (kindsByMonth.get(m) ?? new Set()).add(v.kind))
    }
    for (const m of monthsBetween(PERIOD.from, PERIOD.to).slice(1)) {
      expect([...(kindsByMonth.get(m) ?? [])].sort()).toEqual(['return', 'settlement', 'shipment'])
    }
  })

  it('정가는 ₩9,000~₩38,000, 백 원 단위', () => {
    for (const b of books) {
      expect(b.listPrice).toBeGreaterThanOrEqual(9000)
      expect(b.listPrice).toBeLessThanOrEqual(38000)
      expect(b.listPrice % 100).toBe(0)
    }
  })
})

describe('업무 규칙', () => {
  const byId = new Map<string, Voucher>(vouchers.map((v) => [v.id, v]))

  it('정산 전표는 위탁 거래처에만 있다', () => {
    for (const v of vouchers.filter((v) => v.kind === 'settlement')) {
      expect(partners.find((p) => p.id === v.partnerId)?.defaultTradeType).toBe('consignment')
    }
  })

  it('반품은 같은 거래처·같은 거래 방식의 원 출고에 연결되고 출고 수량을 넘지 않는다', () => {
    const returnedByOrigin = new Map<string, number>()
    for (const v of active) {
      if (v.kind !== 'return') continue
      const origin = byId.get(v.originVoucherId!)!
      expect(origin.kind).toBe('shipment')
      expect(origin.partnerId).toBe(v.partnerId)
      expect(origin.tradeType).toBe(v.tradeType)
      expect(origin.date <= v.date).toBe(true)
      for (const l of v.lines) {
        expect(l.quantity).toBeLessThan(0)
        const originLine = origin.lines[l.originLineIndex!]
        expect(originLine.bookId).toBe(l.bookId)
        const k = `${origin.id}|${l.originLineIndex}`
        returnedByOrigin.set(k, (returnedByOrigin.get(k) ?? 0) - l.quantity)
        expect(returnedByOrigin.get(k)!).toBeLessThanOrEqual(originLine.quantity)
      }
    }
  })

  it('어느 달 말에도 미정산 위탁 잔량이 음수가 아니다', () => {
    for (const m of monthsBetween(PERIOD.from, PERIOD.to)) {
      for (const q of consignmentQuantities(vouchers, `${m}-31`).values()) {
        expect(q.shipped + q.returned - q.settled).toBeGreaterThanOrEqual(0)
      }
    }
  })

  it('집계 수치가 서로 맞는다', () => {
    const total = salesSummary(vouchers, PERIOD)
    expect(total.netSales).toBe(total.firmSales + total.settledSales)
    expect(total.firmReturns).toBeLessThan(0)
    expect(total.settledSales).toBeGreaterThan(0)
    expect(summaryByPartner(vouchers, PERIOD).reduce((s, r) => s + r.netSales, 0)).toBe(total.netSales)
    const balances = consignmentBalances(vouchers, books, partners, PERIOD.to)
    expect(balances.length).toBeGreaterThan(0)
    const q = balances.reduce((s, b) => s + b.remaining, 0)
    expect(q).toBe(total.consignmentShipped + total.consignmentReturned - sumSettledQuantity())
  })

  function sumSettledQuantity() {
    return active.filter((v) => v.kind === 'settlement').flatMap((v) => v.lines).reduce((s, l) => s + l.quantity, 0)
  }

  it('취소 전표가 몇 건 있다', () => {
    expect(vouchers.filter((v) => v.status === 'void').length).toBeGreaterThan(0)
  })
})
