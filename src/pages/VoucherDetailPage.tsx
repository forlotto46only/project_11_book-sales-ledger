import { useCallback, useState } from 'react'
import { TRADE_TYPE_LABELS, VOUCHER_KIND_LABELS } from '../app/labels'
import { href } from '../app/router'
import { useAsync } from '../app/useAsync'
import { useLookups } from '../app/useLookups'
import { ALL_DATES_AS_OF, voidShortages } from '../app/voucherForm'
import { Money, Qty } from '../components/Money'
import { ErrorMessage, Loadable } from '../components/Status'
import { useRepositories } from '../data'
import { formatRateBp } from '../domain/money'

export function VoucherDetailPage({ id }: { id: string }) {
  const { vouchers, reports } = useRepositories()
  const lookups = useLookups()
  const load = useCallback(async () => {
    const voucher = await vouchers.get(id)
    if (!voucher) return { voucher: null, linkedReturns: [], shortages: [] }
    const linkedReturns =
      voucher.kind === 'shipment'
        ? (await vouchers.list({ kind: 'return', partnerId: voucher.partnerId, includeVoid: true })).filter(
            (v) => v.kind === 'return' && v.originVoucherId === voucher.id,
          )
        : []
    // 위탁 출고를 취소하면 이미 정산·반품된 수량 때문에 잔량이 음수가 될 수 있다 → 취소 전에 경고
    const shortages =
      voucher.status === 'active' && voucher.kind === 'shipment' && voucher.tradeType === 'consignment'
        ? voidShortages(voucher, await reports.consignmentBalances(ALL_DATES_AS_OF, voucher.partnerId))
        : []
    return { voucher, linkedReturns, shortages }
  }, [vouchers, reports, id])
  const state = useAsync(load)
  const [voidReason, setVoidReason] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [actionError, setActionError] = useState<unknown>()

  const doVoid = async () => {
    setActionError(undefined)
    try {
      await vouchers.void(id, voidReason)
      setConfirming(false)
      state.reload()
    } catch (error) {
      setActionError(error)
    }
  }

  return (
    <section>
      <p>
        <a href={href('/vouchers')}>← 전표 목록</a>
      </p>
      <Loadable state={state}>
        {({ voucher, linkedReturns, shortages }) => {
          if (!voucher) return <h1>전표를 찾을 수 없습니다: {id}</h1>
          const totalQty = voucher.lines.reduce((s, l) => s + l.quantity, 0)
          const totalAmount = voucher.lines.reduce((s, l) => s + l.amount, 0)
          return (
            <>
              <div className="page-head">
                <h1>
                  {VOUCHER_KIND_LABELS[voucher.kind]} 전표 {voucher.id}
                  {voucher.status === 'void' && <span className="badge">취소됨</span>}
                </h1>
                {voucher.kind === 'shipment' && voucher.status === 'active' && (
                  <div className="actions">
                    <a className="button" href={`${href('/vouchers/new/return')}?origin=${encodeURIComponent(voucher.id)}`}>
                      이 출고의 반품 입력
                    </a>
                  </div>
                )}
              </div>
              <dl className="stats">
                <dt>날짜</dt>
                <dd>{voucher.date}</dd>
                <dt>거래처</dt>
                <dd>
                  <a href={href('/partners', voucher.partnerId)}>{lookups.data?.partnerName(voucher.partnerId) ?? voucher.partnerId}</a>
                </dd>
                <dt>거래 방식</dt>
                <dd>{TRADE_TYPE_LABELS[voucher.tradeType]}</dd>
                {voucher.kind === 'return' && (
                  <>
                    <dt>원 출고</dt>
                    <dd>
                      {voucher.originVoucherId ? (
                        <a href={href('/vouchers', voucher.originVoucherId)}>{voucher.originVoucherId}</a>
                      ) : (
                        '연결 없음'
                      )}
                    </dd>
                  </>
                )}
                {voucher.kind === 'settlement' && (
                  <>
                    <dt>정산 대상 기간</dt>
                    <dd>
                      {voucher.settlementPeriod.from} ~ {voucher.settlementPeriod.to}
                    </dd>
                  </>
                )}
                {voucher.memo && (
                  <>
                    <dt>메모</dt>
                    <dd>{voucher.memo}</dd>
                  </>
                )}
                <dt>입력 시각</dt>
                <dd>{new Date(voucher.createdAt).toLocaleString('ko-KR')}</dd>
              </dl>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>도서</th>
                      <th className="right">수량</th>
                      <th className="right">정가</th>
                      <th className="right">공급률</th>
                      <th className="right">금액</th>
                    </tr>
                  </thead>
                  <tbody>
                    {voucher.lines.map((line, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td>
                          <a href={href('/books', line.bookId)}>{lookups.data?.bookTitle(line.bookId) ?? line.bookId}</a>
                        </td>
                        <td className="right">
                          <Qty value={line.quantity} />
                        </td>
                        <td className="right">
                          <Money amount={line.listPrice} />
                        </td>
                        <td className="right">{formatRateBp(line.supplyRateBp)}</td>
                        <td className="right">
                          <Money amount={line.amount} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" colSpan={2}>
                        합계
                      </th>
                      <td className="right">
                        <Qty value={totalQty} />
                      </td>
                      <td colSpan={2} />
                      <td className="right strong">
                        <Money amount={totalAmount} />
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {voucher.kind === 'shipment' && (
                <section className="panel">
                  <h2>연결된 반품</h2>
                  {linkedReturns.length === 0 ? (
                    <p className="muted">없음</p>
                  ) : (
                    <ul>
                      {linkedReturns.map((r) => (
                        <li key={r.id}>
                          <a href={href('/vouchers', r.id)}>{r.id}</a> · {r.date} ·{' '}
                          <Qty value={r.lines.reduce((s, l) => s + l.quantity, 0)} />
                          {r.status === 'void' && <span className="badge">취소</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {voucher.status === 'active' && (
                <section className="panel danger-zone">
                  <h2>전표 취소</h2>
                  <p className="muted">전표는 지우지 않고 취소 표시만 합니다. 취소한 전표는 집계에서 빠집니다.</p>
                  <div className="filters">
                    <label>
                      취소 사유
                      <input value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="예: 수량 오기" />
                    </label>
                    {confirming ? (
                      <>
                        <button type="button" className="button danger" onClick={doVoid}>
                          정말 취소합니다
                        </button>
                        <button type="button" className="link-button" onClick={() => setConfirming(false)}>
                          그만두기
                        </button>
                      </>
                    ) : (
                      <button type="button" className="button" onClick={() => setConfirming(true)}>
                        이 전표 취소
                      </button>
                    )}
                  </div>
                  {confirming && shortages.length > 0 && (
                    <div className="warning" role="alert">
                      <p>
                        <strong>이 위탁 출고를 취소하면 미정산 위탁 잔량이 0보다 작아집니다.</strong> 이미 정산·반품된
                        수량이 있는지 확인하세요. 먼저 관련 정산·반품 전표를 바로잡는 것이 좋습니다.
                      </p>
                      {shortages.map((s) => (
                        <p key={s.bookId}>
                          {lookups.data?.bookTitle(s.bookId) ?? s.bookId}: 잔량 {s.before.toLocaleString('ko-KR')}부에서{' '}
                          {(-s.change).toLocaleString('ko-KR')}부를 빼면 {s.after.toLocaleString('ko-KR')}부
                        </p>
                      ))}
                    </div>
                  )}
                  {actionError !== undefined && <ErrorMessage error={actionError} />}
                </section>
              )}
            </>
          )
        }}
      </Loadable>
    </section>
  )
}
