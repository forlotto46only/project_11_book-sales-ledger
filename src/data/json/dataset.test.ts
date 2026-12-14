import { describe, expect, it } from 'vitest'
import { ValidationError } from '../../domain/errors'
import { fxBooks, fxPartners, fxVouchers, line } from '../../domain/testFixtures'
import { readEnvelope, validateDataset } from './dataset'

describe('readEnvelope', () => {
  it('schemaVersion 1 봉투에서 items를 꺼낸다', () => {
    expect(readEnvelope({ schemaVersion: 1, items: [1, 2] }, 't')).toEqual([1, 2])
  })

  it('형식이 다르거나 모르는 버전이면 오류', () => {
    expect(() => readEnvelope([1, 2], 't')).toThrow()
    expect(() => readEnvelope({ schemaVersion: 2, items: [] }, 't')).toThrow('지원하지 않는')
    expect(() => readEnvelope({ schemaVersion: 0, items: [] }, 't')).toThrow('변환할 수 없습니다')
  })
})

describe('validateDataset', () => {
  it('정상 데이터는 통과한다', () => {
    expect(() => validateDataset({ books: fxBooks, partners: fxPartners, vouchers: fxVouchers })).not.toThrow()
  })

  it('저장된 금액이 계산값과 다르면 오류', () => {
    const broken = { ...fxVouchers[0], lines: [{ ...line('BK0001', 20, 18000, 6000), amount: 1 }] }
    expect(() => validateDataset({ books: fxBooks, partners: fxPartners, vouchers: [broken] })).toThrow(ValidationError)
  })
})
