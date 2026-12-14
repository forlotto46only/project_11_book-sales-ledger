import { useCallback, useDeferredValue, useState } from 'react'
import { BOOK_STATUS_LABELS } from '../app/labels'
import { formatPeriod } from '../app/period'
import { href } from '../app/router'
import { useAsync } from '../app/useAsync'
import { useLookups } from '../app/useLookups'
import { usePeriod } from '../app/usePeriod'
import { Money } from '../components/Money'
import { PeriodPicker } from '../components/PeriodPicker'
import { Loadable } from '../components/Status'
import { SummaryTable } from '../components/SummaryTable'
import { VoucherTable } from '../components/VoucherTable'
import { useRepositories } from '../data'
import type { Book } from '../domain/types'

export function BooksPage() {
  const { books } = useRepositories()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Book['status'] | ''>('')
  const deferredQuery = useDeferredValue(query)
  const load = useCallback(
    () => books.list({ query: deferredQuery || undefined, status: status || undefined }),
    [books, deferredQuery, status],
  )
  const state = useAsync(load)

  return (
    <section>
      <div className="page-head">
        <h1>도서</h1>
        <div className="actions">
          <a className="button" href={href('/books/new')}>
            도서 등록
          </a>
        </div>
      </div>
      <div className="filters">
        <label>
          검색
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="서명·저자·ISBN" />
        </label>
        <label>
          상태
          <select value={status} onChange={(e) => setStatus(e.target.value as Book['status'] | '')}>
            <option value="">전체</option>
            {(Object.keys(BOOK_STATUS_LABELS) as Book['status'][]).map((s) => (
              <option key={s} value={s}>
                {BOOK_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Loadable state={state}>
        {(rows) => (
          <>
            <p className="muted">{rows.length}종</p>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ISBN</th>
                    <th>서명</th>
                    <th>저자</th>
                    <th className="right">정가</th>
                    <th>발행일</th>
                    <th>상태</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((b) => (
                    <tr key={b.id}>
                      <td className="mono">{b.isbn}</td>
                      <td>
                        <a href={href('/books', b.id)}>{b.title}</a>
                      </td>
                      <td>{b.author}</td>
                      <td className="right">
                        <Money amount={b.listPrice} />
                      </td>
                      <td>{b.publishedOn}</td>
                      <td>{BOOK_STATUS_LABELS[b.status]}</td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="muted">
                        찾는 도서가 없습니다.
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

export function BookDetailPage({ id }: { id: string }) {
  const { books, reports, vouchers } = useRepositories()
  const lookups = useLookups()
  const periodState = usePeriod()
  const { period } = periodState
  const load = useCallback(async () => {
    const book = await books.get(id)
    if (!book) return { book: null }
    const filter = { ...period, bookId: id }
    const [summary, byPartner, list] = await Promise.all([
      reports.summary(filter),
      reports.byPartner(filter),
      vouchers.list({ ...period, bookId: id }),
    ])
    return { book, summary, byPartner, list }
  }, [books, reports, vouchers, id, period])
  const state = useAsync(load)

  return (
    <section>
      <p>
        <a href={href('/books')}>← 도서 목록</a>
      </p>
      <Loadable state={state}>
        {(data) => {
          if (!data.book) return <h1>도서를 찾을 수 없습니다: {id}</h1>
          const { book, summary, byPartner, list } = data
          return (
            <>
              <div className="page-head">
                <h1>{book.title}</h1>
                <div className="actions">
                  <a className="button" href={href('/books', book.id, 'edit')}>
                    수정
                  </a>
                </div>
              </div>
              <dl className="stats">
                <dt>저자</dt>
                <dd>{book.author}</dd>
                <dt>ISBN</dt>
                <dd className="mono">{book.isbn}</dd>
                <dt>정가</dt>
                <dd>
                  <Money amount={book.listPrice} />
                </dd>
                <dt>발행일</dt>
                <dd>{book.publishedOn}</dd>
                <dt>상태</dt>
                <dd>{BOOK_STATUS_LABELS[book.status]}</dd>
              </dl>
              <PeriodPicker state={periodState} />
              <section className="panel">
                <h2>거래처별 판매 ({formatPeriod(period)})</h2>
                <SummaryTable
                  labelHeader="거래처"
                  rows={byPartner!.map((r) => ({
                    ...r,
                    key: r.partnerId,
                    label: lookups.data?.partnerName(r.partnerId) ?? r.partnerId,
                    link: href('/partners', r.partnerId),
                  }))}
                />
                <p className="muted">
                  순매출 합계 <Money amount={summary!.netSales} />
                </p>
              </section>
              <section className="panel">
                <h2>판매 내역</h2>
                <VoucherTable vouchers={list!} bookId={id} partnerName={lookups.data?.partnerName ?? ((x) => x)} />
              </section>
            </>
          )
        }}
      </Loadable>
    </section>
  )
}
