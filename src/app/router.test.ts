import { describe, expect, it } from 'vitest'
import { href, menuOf, parseRoute, splitHash } from './router'

describe('parseRoute', () => {
  it('빈 해시는 대시보드', () => {
    expect(parseRoute('')).toEqual({ name: 'dashboard' })
    expect(parseRoute('#/')).toEqual({ name: 'dashboard' })
  })

  it('목록 화면', () => {
    expect(parseRoute('#/vouchers')).toEqual({ name: 'vouchers' })
    expect(parseRoute('#/consignment')).toEqual({ name: 'consignment' })
    expect(parseRoute('#/reports')).toEqual({ name: 'reports' })
    expect(parseRoute('#/books')).toEqual({ name: 'books' })
    expect(parseRoute('#/partners/')).toEqual({ name: 'partners' })
  })

  it('전표 입력 화면은 종류별로 나뉜다', () => {
    expect(parseRoute('#/vouchers/new/shipment')).toEqual({ name: 'voucherNew', kind: 'shipment' })
    expect(parseRoute('#/vouchers/new/return?origin=VC-2026-00001')).toEqual({ name: 'voucherNew', kind: 'return' })
    expect(parseRoute('#/vouchers/new/settlement')).toEqual({ name: 'voucherNew', kind: 'settlement' })
    expect(parseRoute('#/vouchers/new/unknown').name).toBe('notFound')
    expect(parseRoute('#/vouchers/new').name).toBe('notFound')
  })

  it('상세 화면은 ID를 꺼낸다', () => {
    expect(parseRoute('#/vouchers/VC-2026-00012')).toEqual({ name: 'voucherDetail', id: 'VC-2026-00012' })
    expect(parseRoute('#/books/BK0001')).toEqual({ name: 'bookDetail', id: 'BK0001' })
    expect(parseRoute('#/partners/PT003')).toEqual({ name: 'partnerDetail', id: 'PT003' })
  })

  it('도서·거래처 등록과 수정', () => {
    expect(parseRoute('#/books/new')).toEqual({ name: 'bookForm' })
    expect(parseRoute('#/books/BK0001/edit')).toEqual({ name: 'bookForm', id: 'BK0001' })
    expect(parseRoute('#/partners/new')).toEqual({ name: 'partnerForm' })
    expect(parseRoute('#/partners/PT003/edit')).toEqual({ name: 'partnerForm', id: 'PT003' })
    expect(parseRoute('#/partners/PT003/other').name).toBe('notFound')
    expect(menuOf({ name: 'bookForm' })).toBe('books')
  })

  it('모르는 경로는 notFound', () => {
    expect(parseRoute('#/nothing/here')).toEqual({ name: 'notFound', path: '/nothing/here' })
    expect(parseRoute('#/books/BK0001/extra').name).toBe('notFound')
    expect(parseRoute('#/books/BK0001/edit/x').name).toBe('notFound')
  })
})

describe('splitHash / href', () => {
  it('쿼리를 나눈다', () => {
    const { segments, query } = splitHash('#/vouchers/new/return?origin=VC-1&x=2')
    expect(segments).toEqual(['vouchers', 'new', 'return'])
    expect(query.get('origin')).toBe('VC-1')
  })

  it('href는 경로 조각을 이어 해시를 만든다', () => {
    expect(href('/books', 'BK0001')).toBe('#/books/BK0001')
    expect(href('/')).toBe('#/')
    expect(parseRoute(href('/partners', 'PT 1'))).toEqual({ name: 'partnerDetail', id: 'PT 1' })
  })

  it('menuOf는 상세 화면을 상위 메뉴로 묶는다', () => {
    expect(menuOf({ name: 'voucherNew', kind: 'return' })).toBe('vouchers')
    expect(menuOf({ name: 'bookDetail', id: 'x' })).toBe('books')
    expect(menuOf({ name: 'reports' })).toBe('reports')
  })
})
