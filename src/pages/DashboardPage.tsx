import { useCallback } from 'react'
import { formatPeriod } from '../app/period'
import {
  consignmentReturnRate,
  firmGrossSales,
  firmReturnRate,
  formatPermille,
  sumSummaries,
  topByNetSales,
} from '../app/reportView'
import { href } from '../app/router'
import { useAsync } from '../app/useAsync'
import { useLookups } from '../app/useLookups'
import { usePeriod } from '../app/usePeriod'
import { Money, Qty } from '../components/Money'
import { MonthlyChart } from '../components/MonthlyChart'
import { PeriodPicker } from '../components/PeriodPicker'
import { Loadable } from '../components/Status'
import { useRepositories } from '../data'

const TOP_N = 5

export function DashboardPage() {
  const { reports } = useRepositories()
  const periodState = usePeriod()
  const { period } = periodState
  const lookups = useLookups()

  const load = useCallback(async () => {
    const [summary, monthly, byBook, byPartner, balances] = await Promise.all([
      reports.summary(period),
      reports.monthly(period),
      reports.byBook(period),
      reports.byPartner(period),
      reports.consignmentBalances(period.to),
    ])
    const balanceTotal = {
      quantity: balances.reduce((s, b) => s + b.remaining, 0),
      listValue: balances.reduce((s, b) => s + b.remainingListValue, 0),
      supplyValue: balances.reduce((s, b) => s + b.remainingSupplyValue, 0),
      partners: new Set(balances.map((b) => b.partnerId)).size,
    }
    return { summary, monthly, byBook, byPartner, balanceTotal }
  }, [reports, period])
  const state = useAsync(load)

  return (
    <section>
      <div className="page-head">
        <h1>대시보드</h1>
        <div className="actions">
          <a className="button" href={href('/vouchers/new/shipment')}>
            출고 입력
          </a>
          <a className="button" href={href('/vouchers/new/return')}>
            반품 입력
          </a>
          <a className="button" href={href('/vouchers/new/settlement')}>
            위탁 정산 입력
          </a>
        </div>
      </div>
      <PeriodPicker state={periodState} />

      <Loadable state={state}>
        {({ summary, monthly, byBook, byPartner, balanceTotal }) => (
          <>
            <div className="cards">
              <article className="card">
                <h2>순매출</h2>
                <p className="big">
                  <Money amount={summary.netSales} />
                </p>
                <p className="muted">현매 매출 + 위탁 정산 매출</p>
              </article>
              <article className="card">
                <h2>현매 매출</h2>
                <p className="big">
                  <Money amount={summary.firmSales} />
                </p>
                <p className="muted">
                  출고 <Money amount={firmGrossSales(summary)} /> · 반품 <Money amount={summary.firmReturns} />
                </p>
              </article>
              <article className="card">
                <h2>위탁 정산 매출</h2>
                <p className="big">
                  <Money amount={summary.settledSales} />
                </p>
                <p className="muted">
                  위탁 출고 <Qty value={summary.consignmentShipped} /> · 반품 <Qty value={summary.consignmentReturned} />
                </p>
              </article>
              <article className="card">
                <h2>미정산 위탁 잔량</h2>
                <p className="big">
                  <Qty value={balanceTotal.quantity} />
                </p>
                <p className="muted">
                  정가 <Money amount={balanceTotal.listValue} /> · 공급가 <Money amount={balanceTotal.supplyValue} />
                  <br />
                  {period.to} 기준 · 거래처 {balanceTotal.partners}곳 · <a href={href('/consignment')}>자세히</a>
                </p>
              </article>
            </div>

            <section className="panel">
              <h2>월별 매출 추이</h2>
              <p className="muted">{formatPeriod(period)}</p>
              <MonthlyChart rows={monthly} />
            </section>

            <section className="panel">
              <h2>반품</h2>
              <dl className="stats">
                <dt>현매 반품액</dt>
                <dd>
                  <Money amount={summary.firmReturns} />
                </dd>
                <dt>현매 반품률 (금액)</dt>
                <dd>{formatPermille(firmReturnRate(summary))}</dd>
                <dt>위탁 반품 수량</dt>
                <dd>
                  <Qty value={summary.consignmentReturned} />
                </dd>
                <dt>위탁 반품률 (수량)</dt>
                <dd>{formatPermille(consignmentReturnRate(summary))}</dd>
              </dl>
              <p>
                <a href={href('/consignment?tab=returns')}>반품 전표 보기</a>
              </p>
            </section>

            <div className="two-columns">
              <TopTable
                title="순매출 상위 도서"
                rows={topByNetSales(byBook, TOP_N).map((r) => ({
                  id: r.bookId,
                  name: lookups.data?.bookTitle(r.bookId) ?? r.bookId,
                  link: href('/books', r.bookId),
                  netSales: r.netSales,
                }))}
                total={sumSummaries(byBook).netSales}
              />
              <TopTable
                title="순매출 상위 거래처"
                rows={topByNetSales(byPartner, TOP_N).map((r) => ({
                  id: r.partnerId,
                  name: lookups.data?.partnerName(r.partnerId) ?? r.partnerId,
                  link: href('/partners', r.partnerId),
                  netSales: r.netSales,
                }))}
                total={sumSummaries(byPartner).netSales}
              />
            </div>
          </>
        )}
      </Loadable>
    </section>
  )
}

function TopTable({
  title,
  rows,
  total,
}: {
  title: string
  rows: Array<{ id: string; name: string; link: string; netSales: number }>
  total: number
}) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <p className="muted">이 기간에 거래가 없습니다.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>이름</th>
              <th className="right">순매출</th>
              <th className="right">비중</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td>{i + 1}</td>
                <td>
                  <a href={r.link}>{r.name}</a>
                </td>
                <td className="right">
                  <Money amount={r.netSales} />
                </td>
                <td className="right">{total > 0 ? `${Math.round((r.netSales * 100) / total)}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p>
        <a href={href('/reports')}>전체 집계 보기</a>
      </p>
    </section>
  )
}
