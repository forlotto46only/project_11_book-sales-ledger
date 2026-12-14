import { useCallback, useState } from 'react'
import { TRADE_TYPE_LABELS } from '../app/labels'
import { toIsoDate } from '../app/period'
import { href } from '../app/router'
import { useAsync } from '../app/useAsync'
import { useQuery } from '../app/useHashRoute'
import { useLookups, type Lookups } from '../app/useLookups'
import { usePeriod } from '../app/usePeriod'
import { Money, Qty } from '../components/Money'
import { PeriodPicker } from '../components/PeriodPicker'
import { Loadable } from '../components/Status'
import { Tabs } from '../components/Tabs'
import { useRepositories } from '../data'
import type { ConsignmentBalance, TradeType } from '../domain/types'

type Tab = 'balances' | 'returns'
const TABS = [
  { id: 'balances', label: '미정산 위탁 잔량' },
  { id: 'returns', label: '반품 조회' },
] as const satisfies ReadonlyArray<{ id: Tab; label: string }>

export function ConsignmentPage() {
  const query = useQuery()
  const [tab, setTab] = useState<Tab>(query.get('tab') === 'returns' ? 'returns' : 'balances')
  const lookups = useLookups()
  return (
    <section>
      <div className="page-head">
        <h1>위탁 현황</h1>
        <div className="actions">
          <a className="button" href={href('/vouchers/new/settlement')}>
            위탁 정산 입력
          </a>
        </div>
      </div>
      <Tabs label="위탁 현황 보기" tabs={TABS} value={tab} onChange={setTab} />
      <Loadable state={lookups}>
        {(l) => (tab === 'balances' ? <BalancesTab lookups={l} /> : <ReturnsTab lookups={l} />)}
      </Loadable>
    </section>
  )
}

function BalancesTab({ lookups }: { lookups: Lookups }) {
  const { reports } = useRepositories()
  const [asOf, setAsOf] = useState(() => toIsoDate(new Date()))
  const [partnerId, setPartnerId] = useState('')
  const load = useCallback(() => reports.consignmentBalances(asOf, partnerId || undefined), [reports, asOf, partnerId])
  const state = useAsync(load)
  const consignmentPartners = lookups.partners.filter((p) => p.defaultTradeType === 'consignment' || p.id === partnerId)

  return (
    <>
      <div className="filters">
        <label>
          기준일
          <input type="date" value={asOf} onChange={(e) => e.target.value && setAsOf(e.target.value)} />
        </label>
        <label>
          거래처
          <select value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
            <option value="">전체</option>
            {consignmentPartners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted">
        잔량 = 위탁 출고 + 위탁 반품(음수) − 정산. 정가 금액은 현재 정가, 공급가 금액은 현재 정가 × 원 위탁 출고 공급률(먼저 출고된 묶음부터) 기준입니다.
      </p>
      <Loadable state={state}>
        {(rows) => {
          const total = rows.reduce(
            (s, r) => ({
              remaining: s.remaining + r.remaining,
              list: s.list + r.remainingListValue,
              supply: s.supply + r.remainingSupplyValue,
            }),
            { remaining: 0, list: 0, supply: 0 },
          )
          if (!partnerId) {
            return (
              <PartnerBalanceSummary rows={rows} lookups={lookups} total={total} onSelect={setPartnerId} />
            )
          }
          return (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>거래처</th>
                    <th>도서</th>
                    <th className="right">출고</th>
                    <th className="right">반품</th>
                    <th className="right">정산</th>
                    <th className="right">잔량</th>
                    <th className="right">정가 금액</th>
                    <th className="right">공급가 금액</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={`${r.partnerId}|${r.bookId}`} className={r.remaining < 0 ? 'warn-row' : undefined}>
                      <td>
                        <a href={href('/partners', r.partnerId)}>{lookups.partnerName(r.partnerId)}</a>
                      </td>
                      <td>
                        <a href={href('/books', r.bookId)}>{lookups.bookTitle(r.bookId)}</a>
                      </td>
                      <td className="right">
                        <Qty value={r.shipped} />
                      </td>
                      <td className="right">
                        <Qty value={r.returned} />
                      </td>
                      <td className="right">
                        <Qty value={r.settled} />
                      </td>
                      <td className="right strong">
                        <Qty value={r.remaining} />
                      </td>
                      <td className="right">
                        <Money amount={r.remainingListValue} />
                      </td>
                      <td className="right">
                        <Money amount={r.remainingSupplyValue} />
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="muted">
                        미정산 위탁 잔량이 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
                {rows.length > 1 && (
                  <tfoot>
                    <tr>
                      <th scope="row" colSpan={5}>
                        합계 ({rows.length}줄)
                      </th>
                      <td className="right strong">
                        <Qty value={total.remaining} />
                      </td>
                      <td className="right">
                        <Money amount={total.list} />
                      </td>
                      <td className="right">
                        <Money amount={total.supply} />
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )
        }}
      </Loadable>
    </>
  )
}

/** 거래처별 미정산 잔량 합계. 거래처를 누르면 도서별 상세로 들어간다 */
function PartnerBalanceSummary({
  rows,
  lookups,
  total,
  onSelect,
}: {
  rows: ConsignmentBalance[]
  lookups: Lookups
  total: { remaining: number; list: number; supply: number }
  onSelect: (partnerId: string) => void
}) {
  const groups = new Map<string, { titles: number; remaining: number; list: number; supply: number }>()
  for (const r of rows) {
    const g = groups.get(r.partnerId) ?? { titles: 0, remaining: 0, list: 0, supply: 0 }
    g.titles += 1
    g.remaining += r.remaining
    g.list += r.remainingListValue
    g.supply += r.remainingSupplyValue
    groups.set(r.partnerId, g)
  }
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>거래처</th>
            <th className="right">도서 종수</th>
            <th className="right">잔량</th>
            <th className="right">정가 금액</th>
            <th className="right">공급가 금액</th>
          </tr>
        </thead>
        <tbody>
          {[...groups.entries()].map(([id, g]) => (
            <tr key={id}>
              <td>
                <button type="button" className="link-button" onClick={() => onSelect(id)}>
                  {lookups.partnerName(id)}
                </button>
              </td>
              <td className="right">{g.titles}종</td>
              <td className="right strong">
                <Qty value={g.remaining} />
              </td>
              <td className="right">
                <Money amount={g.list} />
              </td>
              <td className="right">
                <Money amount={g.supply} />
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="muted">
                미정산 위탁 잔량이 없습니다.
              </td>
            </tr>
          )}
        </tbody>
        {groups.size > 1 && (
          <tfoot>
            <tr>
              <th scope="row">합계 ({groups.size}곳)</th>
              <td className="right">{rows.length}줄</td>
              <td className="right strong">
                <Qty value={total.remaining} />
              </td>
              <td className="right">
                <Money amount={total.list} />
              </td>
              <td className="right">
                <Money amount={total.supply} />
              </td>
            </tr>
          </tfoot>
        )}
      </table>
      <p className="muted">거래처 이름을 누르면 도서별 잔량을 봅니다.</p>
    </div>
  )
}

function ReturnsTab({ lookups }: { lookups: Lookups }) {
  const { reports } = useRepositories()
  const periodState = usePeriod()
  const { period } = periodState
  const [tradeType, setTradeType] = useState<TradeType | ''>('')
  const [partnerId, setPartnerId] = useState('')
  const load = useCallback(
    () => reports.returns({ ...period, tradeType: tradeType || undefined, partnerId: partnerId || undefined }),
    [reports, period, tradeType, partnerId],
  )
  const state = useAsync(load)

  return (
    <>
      <PeriodPicker state={periodState} />
      <div className="filters">
        <label>
          거래 방식
          <select value={tradeType} onChange={(e) => setTradeType(e.target.value as TradeType | '')}>
            <option value="">전체</option>
            <option value="firm">현매</option>
            <option value="consignment">위탁</option>
          </select>
        </label>
        <label>
          거래처
          <select value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
            <option value="">전체</option>
            {lookups.partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted">현매 반품은 매출에서 빼고, 위탁 반품은 매출이 아니라 위탁 잔량에서 뺍니다.</p>
      <Loadable state={state}>
        {(rows) => {
          const qty = rows.reduce((s, v) => s + v.lines.reduce((a, l) => a + l.quantity, 0), 0)
          const amount = rows.reduce((s, v) => s + v.lines.reduce((a, l) => a + l.amount, 0), 0)
          return (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>날짜</th>
                    <th>전표</th>
                    <th>거래처</th>
                    <th>방식</th>
                    <th>원 출고</th>
                    <th className="right">수량</th>
                    <th className="right">금액</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((v) => (
                    <tr key={v.id}>
                      <td>{v.date}</td>
                      <td>
                        <a href={href('/vouchers', v.id)}>{v.id}</a>
                      </td>
                      <td>{lookups.partnerName(v.partnerId)}</td>
                      <td>{TRADE_TYPE_LABELS[v.tradeType]}</td>
                      <td>{v.originVoucherId ? <a href={href('/vouchers', v.originVoucherId)}>{v.originVoucherId}</a> : '—'}</td>
                      <td className="right">
                        <Qty value={v.lines.reduce((a, l) => a + l.quantity, 0)} />
                      </td>
                      <td className="right">
                        <Money amount={v.lines.reduce((a, l) => a + l.amount, 0)} />
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="muted">
                        이 기간에 반품이 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
                {rows.length > 1 && (
                  <tfoot>
                    <tr>
                      <th scope="row" colSpan={5}>
                        합계 ({rows.length}건)
                      </th>
                      <td className="right">
                        <Qty value={qty} />
                      </td>
                      <td className="right">
                        <Money amount={amount} />
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )
        }}
      </Loadable>
    </>
  )
}
