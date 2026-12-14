import { useCallback, useState } from 'react'
import { TRADE_TYPE_LABELS, VOUCHER_KIND_LABELS } from '../app/labels'
import { href } from '../app/router'
import { useAsync } from '../app/useAsync'
import { useLookups } from '../app/useLookups'
import { usePeriod } from '../app/usePeriod'
import { PeriodPicker } from '../components/PeriodPicker'
import { Loadable } from '../components/Status'
import { VoucherTable } from '../components/VoucherTable'
import { useRepositories } from '../data'
import type { TradeType, VoucherKind } from '../domain/types'

export function VouchersPage() {
  const { vouchers } = useRepositories()
  const lookups = useLookups()
  const periodState = usePeriod()
  const { period } = periodState
  const [partnerId, setPartnerId] = useState('')
  const [bookId, setBookId] = useState('')
  const [kind, setKind] = useState<VoucherKind | ''>('')
  const [tradeType, setTradeType] = useState<TradeType | ''>('')
  const [includeVoid, setIncludeVoid] = useState(false)

  const load = useCallback(
    () =>
      vouchers.list({
        ...period,
        partnerId: partnerId || undefined,
        bookId: bookId || undefined,
        kind: kind || undefined,
        tradeType: tradeType || undefined,
        includeVoid,
      }),
    [vouchers, period, partnerId, bookId, kind, tradeType, includeVoid],
  )
  const state = useAsync(load)

  return (
    <section>
      <div className="page-head">
        <h1>전표</h1>
        <div className="actions">
          {(Object.keys(VOUCHER_KIND_LABELS) as VoucherKind[]).map((k) => (
            <a key={k} className="button" href={href('/vouchers/new', k)}>
              {VOUCHER_KIND_LABELS[k]} 입력
            </a>
          ))}
        </div>
      </div>
      <PeriodPicker state={periodState} />
      <div className="filters">
        <label>
          거래처
          <select value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
            <option value="">전체</option>
            {lookups.data?.partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          도서
          <select value={bookId} onChange={(e) => setBookId(e.target.value)}>
            <option value="">전체</option>
            {lookups.data?.books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          종류
          <select value={kind} onChange={(e) => setKind(e.target.value as VoucherKind | '')}>
            <option value="">전체</option>
            {(Object.keys(VOUCHER_KIND_LABELS) as VoucherKind[]).map((k) => (
              <option key={k} value={k}>
                {VOUCHER_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          거래 방식
          <select value={tradeType} onChange={(e) => setTradeType(e.target.value as TradeType | '')}>
            <option value="">전체</option>
            {(Object.keys(TRADE_TYPE_LABELS) as TradeType[]).map((t) => (
              <option key={t} value={t}>
                {TRADE_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={includeVoid} onChange={(e) => setIncludeVoid(e.target.checked)} />
          취소 전표 보기
        </label>
      </div>
      <Loadable state={state}>
        {(rows) => (
          <>
            <p className="muted">{rows.length.toLocaleString('ko-KR')}건</p>
            <VoucherTable
              key={JSON.stringify([period, partnerId, bookId, kind, tradeType, includeVoid])}
              vouchers={rows}
              partnerName={lookups.data?.partnerName ?? ((id) => id)}
              bookId={bookId || undefined}
            />
          </>
        )}
      </Loadable>
    </section>
  )
}
