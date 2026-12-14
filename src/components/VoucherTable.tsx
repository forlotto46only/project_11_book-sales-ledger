import { useState } from 'react'
import { TRADE_TYPE_LABELS, VOUCHER_KIND_LABELS } from '../app/labels'
import { href } from '../app/router'
import type { Voucher } from '../domain/types'
import { Money, Qty } from './Money'

const PAGE_SIZE = 100

/** 전표 목록 표. 최근 전표가 위에 오고, 100건씩 더 보여 준다 */
export function VoucherTable({
  vouchers,
  partnerName,
  bookId,
  hidePartner = false,
}: {
  vouchers: Voucher[]
  partnerName: (id: string) => string
  /** 지정하면 이 도서 줄의 수량·금액만 더한다 */
  bookId?: string
  hidePartner?: boolean
}) {
  const [limit, setLimit] = useState(PAGE_SIZE)
  const rows = [...vouchers].reverse()
  const visible = rows.slice(0, limit)
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>날짜</th>
            <th>전표</th>
            <th>종류</th>
            <th>방식</th>
            {!hidePartner && <th>거래처</th>}
            <th className="right">{bookId ? '이 도서 수량' : '수량'}</th>
            <th className="right">{bookId ? '이 도서 금액' : '금액'}</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((v) => {
            const lines = bookId ? v.lines.filter((l) => l.bookId === bookId) : v.lines
            return (
              <tr key={v.id} className={v.status === 'void' ? 'void-row' : undefined}>
                <td>{v.date}</td>
                <td>
                  <a href={href('/vouchers', v.id)}>{v.id}</a>
                  {v.status === 'void' && <span className="badge">취소</span>}
                </td>
                <td>
                  <span className={`badge kind-${v.kind}`}>{VOUCHER_KIND_LABELS[v.kind]}</span>
                </td>
                <td>{TRADE_TYPE_LABELS[v.tradeType]}</td>
                {!hidePartner && <td>{partnerName(v.partnerId)}</td>}
                <td className="right">
                  <Qty value={lines.reduce((s, l) => s + l.quantity, 0)} />
                </td>
                <td className="right">
                  <Money amount={lines.reduce((s, l) => s + l.amount, 0)} />
                </td>
              </tr>
            )
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={hidePartner ? 6 : 7} className="muted">
                전표가 없습니다.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {rows.length > limit && (
        <p>
          <button type="button" className="link-button" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
            더 보기 ({rows.length - limit}건 남음)
          </button>
        </p>
      )}
    </div>
  )
}
