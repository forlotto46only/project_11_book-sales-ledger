import { useState } from 'react'
import {
  compareValues,
  firmGrossSales,
  firmReturnRate,
  formatPermille,
  sumSummaries,
  type SortDirection,
} from '../app/reportView'
import type { SalesSummary } from '../domain/types'
import { Money, Qty } from './Money'

export type SummaryRow = { key: string; label: string; link?: string } & SalesSummary

type ColumnId =
  | 'label'
  | 'firmGross'
  | 'firmReturns'
  | 'firmSales'
  | 'settledSales'
  | 'netSales'
  | 'consignmentShipped'
  | 'consignmentReturned'
  | 'firmReturnRate'

const COLUMNS: Array<{ id: ColumnId; label: string; value: (r: SalesSummary & { label: string }) => string | number }> = [
  { id: 'label', label: '', value: (r) => r.label },
  { id: 'firmGross', label: '현매 출고액', value: firmGrossSales },
  { id: 'firmReturns', label: '현매 반품액', value: (r) => r.firmReturns },
  { id: 'firmSales', label: '현매 매출', value: (r) => r.firmSales },
  { id: 'settledSales', label: '위탁 정산 매출', value: (r) => r.settledSales },
  { id: 'netSales', label: '순매출', value: (r) => r.netSales },
  { id: 'consignmentShipped', label: '위탁 출고', value: (r) => r.consignmentShipped },
  { id: 'consignmentReturned', label: '위탁 반품', value: (r) => r.consignmentReturned },
  { id: 'firmReturnRate', label: '현매 반품률', value: (r) => firmReturnRate(r) ?? -1 },
]

/** 집계 표: 현매·위탁 정산 매출과 위탁 수량을 구분해 보여 준다. 머리글을 누르면 정렬 */
export function SummaryTable({
  rows,
  labelHeader,
  sortable = true,
}: {
  rows: SummaryRow[]
  labelHeader: string
  sortable?: boolean
}) {
  const [sort, setSort] = useState<{ column: ColumnId; direction: SortDirection } | undefined>()
  const sorted = sort
    ? [...rows].sort((a, b) => {
        const col = COLUMNS.find((c) => c.id === sort.column)!
        return compareValues(col.value(a), col.value(b), sort.direction)
      })
    : rows
  const total = sumSummaries(rows)

  const toggle = (column: ColumnId) => {
    if (!sortable) return
    setSort((prev) =>
      prev?.column === column
        ? { column, direction: prev.direction === 'desc' ? 'asc' : 'desc' }
        : { column, direction: column === 'label' ? 'asc' : 'desc' },
    )
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th
                key={c.id}
                className={c.id === 'label' ? undefined : 'right'}
                aria-sort={sort?.column === c.id ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}
              >
                {sortable ? (
                  <button type="button" className="sort-button" onClick={() => toggle(c.id)}>
                    {c.id === 'label' ? labelHeader : c.label}
                    {sort?.column === c.id ? (sort.direction === 'asc' ? ' ▲' : ' ▼') : ''}
                  </button>
                ) : c.id === 'label' ? (
                  labelHeader
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.key}>
              <td>{r.link ? <a href={r.link}>{r.label}</a> : r.label}</td>
              <SummaryCells row={r} />
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={COLUMNS.length} className="muted">
                이 기간에 거래가 없습니다.
              </td>
            </tr>
          )}
        </tbody>
        {rows.length > 1 && (
          <tfoot>
            <tr>
              <th scope="row">합계</th>
              <SummaryCells row={total} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

function SummaryCells({ row }: { row: SalesSummary }) {
  return (
    <>
      <td className="right">
        <Money amount={firmGrossSales(row)} />
      </td>
      <td className="right">
        <Money amount={row.firmReturns} />
      </td>
      <td className="right">
        <Money amount={row.firmSales} />
      </td>
      <td className="right">
        <Money amount={row.settledSales} />
      </td>
      <td className="right strong">
        <Money amount={row.netSales} />
      </td>
      <td className="right">
        <Qty value={row.consignmentShipped} />
      </td>
      <td className="right">
        <Qty value={row.consignmentReturned} />
      </td>
      <td className="right">{formatPermille(firmReturnRate(row))}</td>
    </>
  )
}

