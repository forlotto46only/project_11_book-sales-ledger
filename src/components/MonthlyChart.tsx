import { useState } from 'react'
import { formatMonth } from '../app/period'
import { formatCompactWon, niceScale } from '../app/reportView'
import type { SalesSummary } from '../domain/types'
import { formatWon } from '../lib/format'
import { Money } from './Money'

type MonthRow = { month: string } & SalesSummary

const WIDTH = 720
const HEIGHT = 240
const PAD = { top: 12, right: 8, bottom: 28, left: 56 }
const SERIES = [
  { key: 'firmSales', label: '현매 매출', className: 'series-1' },
  { key: 'settledSales', label: '위탁 정산 매출', className: 'series-2' },
] as const

/**
 * 월별 매출 추이: 현매 매출과 위탁 정산 매출을 쌓은 막대.
 * 현매 매출이 반품 때문에 음수인 달은 막대를 0으로 그리고, 값은 툴팁과 표에 그대로 보여 준다.
 */
export function MonthlyChart({ rows }: { rows: MonthRow[] }) {
  const [hover, setHover] = useState<number>()
  const [showTable, setShowTable] = useState(false)

  const plotW = WIDTH - PAD.left - PAD.right
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const totals = rows.map((r) => Math.max(0, r.firmSales) + Math.max(0, r.settledSales))
  const scale = niceScale(Math.max(0, ...totals))
  const y = (v: number) => PAD.top + plotH - (v / scale.max) * plotH
  const slot = rows.length > 0 ? plotW / rows.length : plotW
  const barW = Math.max(4, Math.min(40, slot * 0.6))
  const ticks: number[] = []
  for (let t = 0; t <= scale.max; t += scale.step) ticks.push(t)
  const hovered = hover === undefined ? undefined : rows[hover]

  return (
    <figure className="chart">
      <div className="chart-head">
        <ul className="legend" aria-label="범례">
          {SERIES.map((s) => (
            <li key={s.key}>
              <span className={`swatch ${s.className}`} aria-hidden="true" />
              {s.label}
            </li>
          ))}
        </ul>
        <button type="button" className="link-button" onClick={() => setShowTable((v) => !v)}>
          {showTable ? '그래프로 보기' : '표로 보기'}
        </button>
      </div>

      {showTable ? (
        <table className="data-table">
          <thead>
            <tr>
              <th>월</th>
              <th className="right">현매 매출</th>
              <th className="right">위탁 정산 매출</th>
              <th className="right">순매출</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month}>
                <td>{formatMonth(r.month)}</td>
                <td className="right">
                  <Money amount={r.firmSales} />
                </td>
                <td className="right">
                  <Money amount={r.settledSales} />
                </td>
                <td className="right">
                  <Money amount={r.netSales} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="chart-plot" onMouseLeave={() => setHover(undefined)}>
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="월별 매출 추이 막대그래프">
            {ticks.map((t) => (
              <g key={t}>
                <line className={t === 0 ? 'axis' : 'grid'} x1={PAD.left} x2={WIDTH - PAD.right} y1={y(t)} y2={y(t)} />
                <text className="tick" x={PAD.left - 6} y={y(t)} dy="0.35em" textAnchor="end">
                  {formatCompactWon(t)}
                </text>
              </g>
            ))}
            {rows.map((r, i) => {
              const cx = PAD.left + slot * i + slot / 2
              const firm = Math.max(0, r.firmSales)
              const settled = Math.max(0, r.settledSales)
              const firmTop = y(firm)
              const settledTop = y(firm + settled)
              // 쌓인 막대 사이 2px 틈
              const gap = firm > 0 && settled > 0 ? 2 : 0
              return (
                <g key={r.month} className={hover === i ? 'bar-group hovered' : 'bar-group'}>
                  {firm > 0 && (
                    <rect className="series-1" x={cx - barW / 2} y={firmTop} width={barW} height={y(0) - firmTop} rx={2} />
                  )}
                  {settled > 0 && (
                    <rect
                      className="series-2"
                      x={cx - barW / 2}
                      y={settledTop}
                      width={barW}
                      height={Math.max(0, firmTop - settledTop - gap)}
                      rx={2}
                    />
                  )}
                  {(rows.length <= 12 || i % 2 === 0) && (
                    <text className="tick" x={cx} y={HEIGHT - 8} textAnchor="middle">
                      {Number(r.month.slice(5, 7))}월
                    </text>
                  )}
                  {/* 막대보다 넓은 마우스 영역 */}
                  <rect
                    className="hit"
                    x={cx - slot / 2}
                    y={PAD.top}
                    width={slot}
                    height={plotH}
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    tabIndex={0}
                    aria-label={`${formatMonth(r.month)} 순매출 ${formatWon(r.netSales)}`}
                  />
                </g>
              )
            })}
          </svg>
          {hovered && hover !== undefined && (
            <div
              className="tooltip"
              style={{ left: `${((PAD.left + slot * hover + slot / 2) / WIDTH) * 100}%` }}
              role="status"
            >
              <strong>{formatMonth(hovered.month)}</strong>
              <dl>
                <dt>
                  <span className="swatch series-1" aria-hidden="true" />
                  현매 매출
                </dt>
                <dd>
                  <Money amount={hovered.firmSales} />
                </dd>
                <dt>
                  <span className="swatch series-2" aria-hidden="true" />
                  위탁 정산 매출
                </dt>
                <dd>
                  <Money amount={hovered.settledSales} />
                </dd>
                <dt>순매출</dt>
                <dd>
                  <Money amount={hovered.netSales} />
                </dd>
              </dl>
            </div>
          )}
        </div>
      )}
    </figure>
  )
}
