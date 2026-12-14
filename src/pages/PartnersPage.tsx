import { useCallback, useDeferredValue, useState } from 'react'
import { CHANNEL_LABELS, TRADE_TYPE_LABELS } from '../app/labels'
import { toIsoDate } from '../app/period'
import { href } from '../app/router'
import { useAsync } from '../app/useAsync'
import { useLookups } from '../app/useLookups'
import { usePeriod } from '../app/usePeriod'
import { Money, Qty } from '../components/Money'
import { PeriodPicker } from '../components/PeriodPicker'
import { Loadable } from '../components/Status'
import { VoucherTable } from '../components/VoucherTable'
import { useRepositories } from '../data'
import { formatRateBp } from '../domain/money'
import type { Partner, TradeType } from '../domain/types'

export function PartnersPage() {
  const { partners } = useRepositories()
  const [query, setQuery] = useState('')
  const [tradeType, setTradeType] = useState<TradeType | ''>('')
  const [channel, setChannel] = useState<Partner['channel'] | ''>('')
  const deferredQuery = useDeferredValue(query)
  const load = useCallback(
    () =>
      partners.list({
        query: deferredQuery || undefined,
        tradeType: tradeType || undefined,
        channel: channel || undefined,
      }),
    [partners, deferredQuery, tradeType, channel],
  )
  const state = useAsync(load)

  return (
    <section>
      <div className="page-head">
        <h1>거래처</h1>
        <div className="actions">
          <a className="button" href={href('/partners/new')}>
            거래처 등록
          </a>
        </div>
      </div>
      <div className="filters">
        <label>
          검색
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="거래처명" />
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
        <label>
          유형
          <select value={channel} onChange={(e) => setChannel(e.target.value as Partner['channel'] | '')}>
            <option value="">전체</option>
            {(Object.keys(CHANNEL_LABELS) as Partner['channel'][]).map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Loadable state={state}>
        {(rows) => (
          <>
            <p className="muted">{rows.length}곳</p>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>거래처</th>
                    <th>유형</th>
                    <th>기본 거래 방식</th>
                    <th className="right">기본 공급률</th>
                    <th>상태</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id} className={p.active ? undefined : 'void-row'}>
                      <td>
                        <a href={href('/partners', p.id)}>{p.name}</a>
                      </td>
                      <td>{CHANNEL_LABELS[p.channel]}</td>
                      <td>{TRADE_TYPE_LABELS[p.defaultTradeType]}</td>
                      <td className="right">{formatRateBp(p.defaultSupplyRateBp)}</td>
                      <td>{p.active ? '거래 중' : '거래 중지'}</td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="muted">
                        찾는 거래처가 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Loadable>
    </section>
  )
}

export function PartnerDetailPage({ id }: { id: string }) {
  const { partners, reports, vouchers } = useRepositories()
  const lookups = useLookups()
  const periodState = usePeriod()
  const { period } = periodState
  const load = useCallback(async () => {
    const partner = await partners.get(id)
    if (!partner) return { partner: null }
    const [summary, balances, list] = await Promise.all([
      reports.summary({ ...period, partnerId: id }),
      reports.consignmentBalances(toIsoDate(new Date()), id),
      vouchers.list({ ...period, partnerId: id }),
    ])
    return { partner, summary, balances, list }
  }, [partners, reports, vouchers, id, period])
  const state = useAsync(load)

  return (
    <section>
      <p>
        <a href={href('/partners')}>← 거래처 목록</a>
      </p>
      <Loadable state={state}>
        {(data) => {
          if (!data.partner) return <h1>거래처를 찾을 수 없습니다: {id}</h1>
          const { partner, summary, balances, list } = data
          return (
            <>
              <div className="page-head">
                <h1>{partner.name}</h1>
                <div className="actions">
                  <a className="button" href={href('/partners', id, 'edit')}>
                    수정
                  </a>
                  <a className="button" href={`${href('/vouchers/new/shipment')}?partner=${encodeURIComponent(id)}`}>
                    출고 입력
                  </a>
                  {partner.defaultTradeType === 'consignment' && (
                    <a className="button" href={`${href('/vouchers/new/settlement')}?partner=${encodeURIComponent(id)}`}>
                      위탁 정산 입력
                    </a>
                  )}
                </div>
              </div>
              <dl className="stats">
                <dt>유형</dt>
                <dd>{CHANNEL_LABELS[partner.channel]}</dd>
                <dt>기본 거래 방식</dt>
                <dd>{TRADE_TYPE_LABELS[partner.defaultTradeType]}</dd>
                <dt>기본 공급률</dt>
                <dd>{formatRateBp(partner.defaultSupplyRateBp)}</dd>
                <dt>상태</dt>
                <dd>{partner.active ? '거래 중' : '거래 중지'}</dd>
                {partner.memo && (
                  <>
                    <dt>메모</dt>
                    <dd>{partner.memo}</dd>
                  </>
                )}
              </dl>
              <PeriodPicker state={periodState} />
              <dl className="stats">
                <dt>현매 매출</dt>
                <dd>
                  <Money amount={summary!.firmSales} /> (반품 <Money amount={summary!.firmReturns} />)
                </dd>
                <dt>위탁 정산 매출</dt>
                <dd>
                  <Money amount={summary!.settledSales} />
                </dd>
                <dt>순매출</dt>
                <dd>
                  <Money amount={summary!.netSales} />
                </dd>
              </dl>
              {balances!.length > 0 && (
                <section className="panel">
                  <h2>미정산 위탁 잔량 (오늘 기준)</h2>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>도서</th>
                          <th className="right">잔량</th>
                          <th className="right">공급가 금액</th>
                        </tr>
                      </thead>
                      <tbody>
                        {balances!.map((b) => (
                          <tr key={b.bookId}>
                            <td>
                              <a href={href('/books', b.bookId)}>{lookups.data?.bookTitle(b.bookId) ?? b.bookId}</a>
                            </td>
                            <td className="right">
                              <Qty value={b.remaining} />
                            </td>
                            <td className="right">
                              <Money amount={b.remainingSupplyValue} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
              <section className="panel">
                <h2>거래 원장</h2>
                <VoucherTable vouchers={list!} hidePartner partnerName={(x) => x} />
              </section>
            </>
          )
        }}
      </Loadable>
    </section>
  )
}
