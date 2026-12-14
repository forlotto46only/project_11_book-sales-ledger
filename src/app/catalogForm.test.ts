import { describe, expect, it } from 'vitest'
import { createJsonRepositories } from '../data/json/jsonRepositories'
import { fxBooks, fxPartners, fxVouchers } from '../domain/testFixtures'
import {
  bookDraftToInput,
  bookToDraft,
  emptyBookDraft,
  emptyPartnerDraft,
  partnerDraftToInput,
  partnerToDraft,
  type BookDraft,
} from './catalogForm'

const validBook = (patch: Partial<BookDraft> = {}): BookDraft => ({
  ...emptyBookDraft('2026-12-14'),
  isbn: '979-11-9999-003-6',
  title: ' 새 가상 도서 ',
  author: '가상 저자',
  listPrice: '16,800',
  ...patch,
})

describe('도서 폼', () => {
  it('입력값을 도서로 바꾼다 (앞뒤 공백 제거, 정가 쉼표 허용)', () => {
    expect(bookDraftToInput(validBook())).toEqual({
      errors: {},
      input: {
        isbn: '979-11-9999-003-6',
        title: '새 가상 도서',
        author: '가상 저자',
        listPrice: 16800,
        publishedOn: '2026-12-14',
        status: 'active',
      },
    })
  })

  it('칸별 오류', () => {
    const { input, errors } = bookDraftToInput(
      validBook({ isbn: '979-11-9999-003-7', title: ' ', author: '', listPrice: '1.5', publishedOn: '' }),
    )
    expect(input).toBeUndefined()
    expect(Object.keys(errors).sort()).toEqual(['author', 'isbn', 'listPrice', 'publishedOn', 'title'])
  })

  it('다른 도서와 ISBN이 같으면 오류 (하이픈 무시)', () => {
    expect(bookDraftToInput(validBook({ isbn: '9791199990012' }), fxBooks).errors.isbn).toBe('이미 등록된 ISBN입니다')
  })

  it('기존 도서를 폼으로 바꿨다가 되돌리면 같다', () => {
    const { id, ...rest } = fxBooks[0]
    expect(id).toBe('BK0001')
    expect(bookDraftToInput(bookToDraft(fxBooks[0])).input).toEqual(rest)
  })
})

describe('거래처 폼', () => {
  it('공급률 %를 만분율로', () => {
    const { input } = partnerDraftToInput({ ...emptyPartnerDraft(), name: '새 가상 서점', defaultSupplyRate: '67.5' })
    expect(input).toEqual({
      name: '새 가상 서점',
      channel: 'bookstore',
      defaultTradeType: 'firm',
      defaultSupplyRateBp: 6750,
      active: true,
    })
  })

  it('이름이 비었거나 겹치면, 공급률이 범위 밖이면 오류', () => {
    expect(partnerDraftToInput({ ...emptyPartnerDraft(), name: '' }).errors.name).toBe('거래처명을 입력하세요')
    expect(partnerDraftToInput({ ...emptyPartnerDraft(), name: '현매서점' }, fxPartners).errors.name).toBe(
      '같은 이름의 거래처가 있습니다',
    )
    expect(partnerDraftToInput({ ...emptyPartnerDraft(), name: 'x', defaultSupplyRate: '0' }).errors.defaultSupplyRate).toBeDefined()
  })

  it('수정 때 메모를 지우면 저장된 메모도 지워진다', async () => {
    const repos = createJsonRepositories({
      books: fxBooks,
      partners: [{ ...fxPartners[0], memo: '옛 메모' }],
      vouchers: fxVouchers.filter((v) => v.partnerId === 'PT001'),
    })
    const draft = { ...partnerToDraft((await repos.partners.get('PT001'))!), memo: '' }
    const updated = await repos.partners.update('PT001', partnerDraftToInput(draft).input!)
    expect(updated.memo).toBeUndefined()
    expect(updated.defaultSupplyRateBp).toBe(6500)
  })
})
