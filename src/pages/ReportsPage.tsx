import { useCallback, useState } from 'react'
import { formatMonth, formatPeriod } from '../app/period'
import { href } from '../app/router'
import { useAsync } from '../app/useAsync'
import { useQuery } from '../app/useHashRoute'
import { useLookups } from '../app/useLookups'
import { usePeriod } from '../app/usePeriod'
import { PeriodPicker } from '../components/PeriodPicker'
import { Loadable } from '../components/Status'
import { SummaryTable, type SummaryRow } from '../components/SummaryTable'
import { Tabs } from '../components/Tabs'
import { useRepositories } from '../data'

type Tab = 'monthly' | 'book' | 'partner'
const TABS = [
  { id: 'monthly', label: '월별' },
  { id: 'book', label: '도서별' },
  { id: 'partner', label: '거래처별' },
] as const satisfies ReadonlyArray<{ id: Tab; label: string }>

export function ReportsPage() {
  const { reports } = useRepositories()
  const query = useQuery()
  const initialTab = TABS.find((t) => t.id === query.get('tab'))?.id ?? 'monthly'
  const [tab, setTab] = useState<Tab>(initialTab)
  const periodState = usePeriod()
  const { period } = periodState
  const lookups = useLookups()

  const load = useCallback(async (): Promise<SummaryRow[]> => {
    if (tab === 'monthly') {
      const rows = await reports.monthly(period)
      return rows.map((r) => ({ ...r, key: r.month, label: formatMonth(r.month) }))
    }
    if (tab === 'book') {
      const rows = await reports.byBook(period)
      return rows.map((r) => ({ ...r, key: r.bookId, label: r.bookId, link: href('/books', r.bookId) }))
    }
    const rows = await reports.byPartner(period)
    return rows.map((r) => ({ ...r, key: r.partnerId, label: r.partnerId, link: href('/partners', r.partnerId) }))
  }, [reports, period, tab])
  const state = useAsync(load)

  const withNames = (rows: SummaryRow[]): SummaryRow[] =>
    tab === 'book'
      ? rows.map((r) => ({ ...r, label: lookups.data?.bookTitle(r.key) ?? r.key }))
      : tab === 'partner'
        ? rows.map((r) => ({ ...r, label: lookups.data?.partnerName(r.key) ?? r.key }))
        : rows

  return (
    <section>
      <div className="page-head">
        <h1>집계</h1>
      </div>
      <PeriodPicker state={periodState} />
      <Tabs label="집계 기준" tabs={TABS} value={tab} onChange={setTab} />
      <p className="muted">
        {formatPeriod(period)} · 현매 매출은 반품 차감 후 금액, 위탁은 정산 시점에 매출로 잡습니다. 위탁 출고·반품은
        수량입니다.
      </p>
      <Loadable state={state}>
        {(rows) => (
          <SummaryTable
            key={tab}
            rows={withNames(rows)}
            labelHeader={tab === 'monthly' ? '월' : tab === 'book' ? '도서' : '거래처'}
            sortable={tab !== 'monthly'}
          />
        )}
      </Loadable>
    </section>
  )
}
