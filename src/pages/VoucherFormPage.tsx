import { useCallback, useEffect, useMemo, useState } from 'react'
import { TRADE_TYPE_LABELS, VOUCHER_KIND_LABELS } from '../app/labels'
import { presetPeriod, toIsoDate } from '../app/period'
import { href } from '../app/router'
import { useAsync } from '../app/useAsync'
import { useQuery } from '../app/useHashRoute'
import { useLookups, type Lookups } from '../app/useLookups'
import {
  consignmentShortages,
  draftToInput,
  draftTotals,
  formatRateInput,
  isBlankLine,
  lineErrors,
  previewLineAmount,
  returnLinesFromOrigin,
  type LineDraft,
  type VoucherDraft,
} from '../app/voucherForm'
import { Money, Qty } from '../components/Money'
import { ErrorMessage, Loadable } from '../components/Status'
import { useRepositories } from '../data'
import { consignmentLots, lotsByRate, type ConsignmentLot } from '../domain/consignmentLots'
import type { ConsignmentBalance, ReturnVoucher, ShipmentVoucher, TradeType, VoucherKind } from '../domain/types'

let keySeq = 0
const newKey = () => `line-${++keySeq}`

function emptyLine(supplyRate: string): LineDraft {
  return { key: newKey(), bookId: '', quantity: '', listPrice: '', supplyRate }
}

const HELP: Record<VoucherKind, string> = {
  shipment: '현매 출고는 바로 매출이 되고, 위탁 출고는 미정산 위탁 잔량으로 잡힙니다.',
  return:
    '반품 수량은 양수로 입력하면 저장할 때 음수로 바뀝니다. 원 출고 전표를 고르면 그 줄을 불러와 반품 가능 수량을 넘지 않게 확인합니다.',
  settlement: '거래처의 판매 보고 수량을 입력하면 위탁 정산 매출로 확정되고 미정산 잔량이 줄어듭니다.',
}

/** 출고·반품·위탁 정산 전표 입력 화면 */
export function VoucherFormPage({ kind }: { kind: VoucherKind }) {
  const lookups = useLookups()
  return (
    <section>
      <p>
        <a href={href('/vouchers')}>← 전표 목록</a>
      </p>
      <h1>{VOUCHER_KIND_LABELS[kind]} 입력</h1>
      <p className="muted">{HELP[kind]}</p>
      <Loadable state={lookups}>{(l) => <VoucherForm kind={kind} lookups={l} />}</Loadable>
    </section>
  )
}

function VoucherForm({ kind, lookups }: { kind: VoucherKind; lookups: Lookups }) {
  const { vouchers, reports } = useRepositories()
  const query = useQuery()
  const today = toIsoDate(new Date())
  const lastMonth = presetPeriod('lastMonth', today)

  const initialPartner = lookups.partnerById.get(query.get('partner') ?? '')
  const [draft, setDraft] = useState<VoucherDraft>(() => ({
    kind,
    date: today,
    partnerId: initialPartner?.id ?? '',
    tradeType: kind === 'settlement' ? 'consignment' : (initialPartner?.defaultTradeType ?? 'firm'),
    memo: '',
    originVoucherId: '',
    settlementFrom: lastMonth.from,
    settlementTo: lastMonth.to,
    lines: kind === 'settlement' ? [] : [emptyLine(initialPartner ? formatRateInput(initialPartner.defaultSupplyRateBp) : '')],
  }))
  const [defaultRate, setDefaultRate] = useState(initialPartner ? formatRateInput(initialPartner.defaultSupplyRateBp) : '')
  /** 위탁 정산: 도서별 입력값 (잔량 목록이 다시 불러와져도 입력이 남도록 따로 둔다) */
  const [settleInputs, setSettleInputs] = useState<Record<string, Partial<LineDraft>>>({})
  const [submitErrors, setSubmitErrors] = useState<unknown>()
  const [showErrors, setShowErrors] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const [saving, setSaving] = useState(false)

  const partner = lookups.partnerById.get(draft.partnerId)
  const partnerOptions = lookups.partners.filter(
    (p) => (p.active || p.id === draft.partnerId) && (kind !== 'settlement' || p.defaultTradeType === 'consignment'),
  )

  // 위탁 반품·정산: 전표 날짜 기준 미정산 잔량 (정산 줄 목록과 잔량 음수 경고에 쓴다)
  const needsBalances = draft.tradeType === 'consignment' && kind !== 'shipment' && !!draft.partnerId
  const loadBalances = useCallback(
    async (): Promise<ConsignmentBalance[]> =>
      needsBalances ? reports.consignmentBalances(draft.date, draft.partnerId) : [],
    [reports, needsBalances, draft.date, draft.partnerId],
  )
  const balances = useAsync(loadBalances)

  // 위탁 정산: 도서별로 아직 정산되지 않은 위탁 출고 묶음 (원 출고 공급률을 채우는 데 쓴다)
  const loadLots = useCallback(async (): Promise<Map<string, ConsignmentLot[]>> => {
    if (kind !== 'settlement' || !draft.partnerId) return new Map()
    const list = await vouchers.list({ partnerId: draft.partnerId, tradeType: 'consignment', to: draft.date })
    return consignmentLots(list, draft.partnerId, draft.date)
  }, [vouchers, kind, draft.partnerId, draft.date])
  const lots = useAsync(loadLots)

  // 반품: 원 출고 전표 후보 (같은 거래처·같은 거래 방식)
  const loadOrigins = useCallback(async (): Promise<ShipmentVoucher[]> => {
    if (kind !== 'return' || !draft.partnerId) return []
    const list = await vouchers.list({ kind: 'shipment', partnerId: draft.partnerId, tradeType: draft.tradeType, to: draft.date })
    return list.filter((v): v is ShipmentVoucher => v.kind === 'shipment').reverse()
  }, [vouchers, kind, draft.partnerId, draft.tradeType, draft.date])
  const origins = useAsync(loadOrigins)

  const selectOrigin = useCallback(
    async (originId: string) => {
      if (!originId) {
        setDraft((d) => ({ ...d, originVoucherId: '', lines: [emptyLine(defaultRate)] }))
        return
      }
      const origin = await vouchers.get(originId)
      if (!origin || origin.kind !== 'shipment') return
      const previous = (await vouchers.list({ kind: 'return', partnerId: origin.partnerId })).filter(
        (v): v is ReturnVoucher => v.kind === 'return',
      )
      setDraft((d) => ({
        ...d,
        partnerId: origin.partnerId,
        tradeType: origin.tradeType,
        originVoucherId: origin.id,
        lines: returnLinesFromOrigin(origin, previous, newKey),
      }))
    },
    [vouchers, defaultRate],
  )

  // 주소에 ?origin=전표번호 가 있으면 그 출고의 반품으로 시작한다
  const originParam = kind === 'return' ? query.get('origin') : null
  useEffect(() => {
    if (!originParam) return
    void vouchers.get(originParam).then((origin) => {
      if (!origin || origin.kind !== 'shipment') return
      const p = lookups.partnerById.get(origin.partnerId)
      if (p) setDefaultRate(formatRateInput(p.defaultSupplyRateBp))
      void selectOrigin(originParam)
    })
    // 처음 한 번만 실행한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originParam])

  // 위탁 정산 줄: 잔량이 있는 도서마다 한 줄
  const settlementLines = useMemo<LineDraft[]>(() => {
    if (kind !== 'settlement') return []
    return (balances.data ?? [])
      .filter((b) => b.remaining > 0)
      .map((b) => {
        // 원 위탁 출고의 공급률 (가장 먼저 출고된 미정산 묶음). 출고 기록이 없으면 거래처 기본 공급률
        const firstLot = lots.data?.get(b.bookId)?.[0]
        return {
          key: b.bookId,
          bookId: b.bookId,
          quantity: '',
          listPrice: String(lookups.bookById.get(b.bookId)?.listPrice ?? ''),
          supplyRate: firstLot ? formatRateInput(firstLot.supplyRateBp) : defaultRate,
          limit: b.remaining,
          ...settleInputs[b.bookId],
        }
      })
  }, [kind, balances.data, lots.data, lookups.bookById, defaultRate, settleInputs])

  const effective: VoucherDraft = kind === 'settlement' ? { ...draft, lines: settlementLines } : draft
  const result = draftToInput(effective)
  const totals = draftTotals(effective)
  const shortages = needsBalances && balances.data ? consignmentShortages(effective, balances.data) : []

  const changePartner = (partnerId: string) => {
    const p = lookups.partnerById.get(partnerId)
    const rate = p ? formatRateInput(p.defaultSupplyRateBp) : ''
    setDefaultRate(rate)
    setSettleInputs({})
    setAcknowledged(false)
    setDraft((d) => ({
      ...d,
      partnerId,
      tradeType: kind === 'settlement' ? 'consignment' : (p?.defaultTradeType ?? d.tradeType),
      originVoucherId: '',
      lines:
        kind === 'settlement'
          ? []
          : d.originVoucherId
            ? [emptyLine(rate)]
            : d.lines.map((l) => (l.supplyRate === defaultRate || !l.supplyRate ? { ...l, supplyRate: rate } : l)),
    }))
  }

  const changeDefaultRate = (rate: string) => {
    setDefaultRate(rate)
    // 기본값을 따르던 줄만 바꾼다 (줄별로 고친 공급률은 그대로)
    setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.supplyRate === defaultRate ? { ...l, supplyRate: rate } : l)) }))
    setSettleInputs((s) =>
      Object.fromEntries(
        Object.entries(s).map(([k, v]) => [k, v.supplyRate === defaultRate ? { ...v, supplyRate: rate } : v]),
      ),
    )
  }

  const updateLine = (key: string, patch: Partial<LineDraft>) => {
    setAcknowledged(false)
    if (kind === 'settlement') {
      setSettleInputs((s) => ({ ...s, [key]: { ...s[key], ...patch } }))
      return
    }
    setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }))
  }

  const chooseBook = (key: string, bookId: string) => {
    const book = lookups.bookById.get(bookId)
    updateLine(key, { bookId, listPrice: book ? String(book.listPrice) : '' })
  }

  const save = async () => {
    setShowErrors(true)
    setSubmitErrors(undefined)
    if (!result.input) return
    if (shortages.length > 0 && !acknowledged) return
    setSaving(true)
    try {
      const created = await vouchers.create(result.input)
      window.location.hash = href('/vouchers', created.id)
    } catch (error) {
      setSubmitErrors(error)
      setSaving(false)
    }
  }

  const fromOrigin = kind === 'return' && !!draft.originVoucherId
  const lines = effective.lines

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div className="form-grid">
        <label>
          날짜
          <input
            type="date"
            value={draft.date}
            onChange={(e) => {
              setAcknowledged(false)
              setDraft((d) => ({ ...d, date: e.target.value }))
            }}
            required
          />
        </label>
        <label>
          거래처
          <select
            value={draft.partnerId}
            onChange={(e) => changePartner(e.target.value)}
            aria-invalid={showErrors && !draft.partnerId}
            required
          >
            <option value="">고르세요</option>
            {partnerOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({TRADE_TYPE_LABELS[p.defaultTradeType]})
              </option>
            ))}
          </select>
        </label>
        <label>
          거래 방식
          <select
            value={draft.tradeType}
            disabled={kind === 'settlement' || fromOrigin}
            onChange={(e) => {
              setAcknowledged(false)
              setDraft((d) => ({ ...d, tradeType: e.target.value as TradeType }))
            }}
          >
            {(Object.keys(TRADE_TYPE_LABELS) as TradeType[]).map((t) => (
              <option key={t} value={t}>
                {TRADE_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
        {!fromOrigin && (
          <label>
            기본 공급률(%)
            <input
              inputMode="decimal"
              value={defaultRate}
              onChange={(e) => changeDefaultRate(e.target.value)}
              size={6}
              placeholder="예: 65"
            />
          </label>
        )}
        {kind === 'settlement' && (
          <>
            <label>
              정산 대상 기간 시작
              <input
                type="date"
                value={draft.settlementFrom}
                onChange={(e) => setDraft((d) => ({ ...d, settlementFrom: e.target.value }))}
              />
            </label>
            <label>
              끝
              <input
                type="date"
                value={draft.settlementTo}
                onChange={(e) => setDraft((d) => ({ ...d, settlementTo: e.target.value }))}
              />
            </label>
          </>
        )}
        {kind === 'return' && (
          <label>
            원 출고 전표
            <select
              value={draft.originVoucherId}
              onChange={(e) => {
                setAcknowledged(false)
                void selectOrigin(e.target.value)
              }}
              disabled={!draft.partnerId}
            >
              <option value="">연결 없이 직접 입력</option>
              {draft.originVoucherId && !origins.data?.some((o) => o.id === draft.originVoucherId) && (
                <option value={draft.originVoucherId}>{draft.originVoucherId}</option>
              )}
              {origins.data?.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.date} · {o.id} · {o.lines.reduce((s, l) => s + l.quantity, 0).toLocaleString('ko-KR')}부
                </option>
              ))}
            </select>
          </label>
        )}
        {partner && (
          <p className="muted">
            {partner.name}: 기본 {TRADE_TYPE_LABELS[partner.defaultTradeType]}, 공급률{' '}
            {formatRateInput(partner.defaultSupplyRateBp)}%
          </p>
        )}
      </div>

      {kind === 'settlement' && !draft.partnerId && <p className="muted">위탁 거래처를 고르면 미정산 잔량 목록이 나옵니다.</p>}
      {kind === 'settlement' && draft.partnerId && balances.data && settlementLines.length === 0 && (
        <p className="muted">{draft.date} 기준 이 거래처의 미정산 위탁 잔량이 없습니다.</p>
      )}

      {lines.length > 0 && (
        <div className="table-wrap">
          <table className="data-table line-table">
            <thead>
              <tr>
                <th>도서</th>
                {kind === 'settlement' && <th className="right">미정산 잔량</th>}
                {fromOrigin && <th className="right">반품 가능</th>}
                <th className="right">{kind === 'return' ? '반품 수량' : kind === 'settlement' ? '판매 보고 수량' : '수량'}</th>
                <th className="right">정가</th>
                <th className="right">공급률(%)</th>
                <th className="right">금액</th>
                {kind !== 'settlement' && !fromOrigin && <th />}
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const amount = previewLineAmount(kind, line)
                const errors = showErrors && !isBlankLine(line) ? lineErrors(line) : []
                const fixedBook = kind === 'settlement' || fromOrigin
                return (
                  <tr key={line.key}>
                    <td>
                      {fixedBook ? (
                        <a href={href('/books', line.bookId)}>{lookups.bookTitle(line.bookId)}</a>
                      ) : (
                        <select
                          value={line.bookId}
                          onChange={(e) => chooseBook(line.key, e.target.value)}
                          aria-label="도서"
                          aria-invalid={showErrors && !line.bookId}
                        >
                          <option value="">도서를 고르세요</option>
                          {lookups.books.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.title}
                              {b.status === 'outOfPrint' ? ' (절판)' : ''}
                            </option>
                          ))}
                        </select>
                      )}
                      {kind === 'settlement' && <RateMix lots={lots.data?.get(line.bookId)} quantity={line.quantity} />}
                      {errors.length > 0 && <div className="line-error">{errors.join(' · ')}</div>}
                    </td>
                    {(kind === 'settlement' || fromOrigin) && (
                      <td className="right">
                        <Qty value={line.limit ?? 0} />
                      </td>
                    )}
                    <td className="right">
                      <input
                        className="qty-input"
                        inputMode="numeric"
                        value={line.quantity}
                        onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                        aria-label="수량"
                        placeholder={fixedBook ? '0' : undefined}
                      />
                    </td>
                    <td className="right">
                      <input
                        inputMode="numeric"
                        value={line.listPrice}
                        onChange={(e) => updateLine(line.key, { listPrice: e.target.value })}
                        aria-label="정가"
                        size={8}
                      />
                    </td>
                    <td className="right">
                      <input
                        inputMode="decimal"
                        value={line.supplyRate}
                        onChange={(e) => updateLine(line.key, { supplyRate: e.target.value })}
                        aria-label="공급률"
                        size={5}
                      />
                    </td>
                    <td className="right">{amount === undefined ? '—' : <Money amount={amount} />}</td>
                    {kind !== 'settlement' && !fromOrigin && (
                      <td>
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => setDraft((d) => ({ ...d, lines: d.lines.filter((l) => l.key !== line.key) }))}
                          disabled={lines.length === 1}
                        >
                          줄 삭제
                        </button>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={kind === 'settlement' || fromOrigin ? 2 : 1}>
                  합계
                </th>
                <td className="right">
                  <Qty value={totals.quantity} />
                </td>
                <td colSpan={2} />
                <td className="right strong">
                  <Money amount={totals.amount} />
                </td>
                {kind !== 'settlement' && !fromOrigin && <td />}
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {kind !== 'settlement' && !fromOrigin && (
        <p>
          <button
            type="button"
            className="link-button"
            onClick={() => setDraft((d) => ({ ...d, lines: [...d.lines, emptyLine(defaultRate)] }))}
          >
            + 줄 추가
          </button>
        </p>
      )}

      <div className="form-grid">
        <label style={{ flex: 1 }}>
          메모
          <input value={draft.memo} onChange={(e) => setDraft((d) => ({ ...d, memo: e.target.value }))} />
        </label>
      </div>

      {showErrors && result.errors.length > 0 && <ErrorMessage error={{ errors: result.errors }} />}
      {submitErrors !== undefined && <ErrorMessage error={submitErrors} />}

      {shortages.length > 0 && (
        <div className="warning" role="alert">
          <p>
            <strong>미정산 위탁 잔량이 0보다 작아집니다.</strong> 저장은 할 수 있지만 수량을 다시 확인하세요.
          </p>
          {shortages.map((s) => (
            <p key={s.bookId}>
              {lookups.bookTitle(s.bookId)}: 잔량 {s.before.toLocaleString('ko-KR')}부에서 {(-s.change).toLocaleString('ko-KR')}부를
              빼면 {s.after.toLocaleString('ko-KR')}부
            </p>
          ))}
          <label className="checkbox">
            <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} /> 확인했습니다.
            이대로 저장합니다
          </label>
        </div>
      )}

      <div className="form-footer">
        <button type="submit" className="button primary" disabled={saving || (shortages.length > 0 && !acknowledged)}>
          {saving ? '저장 중…' : `${VOUCHER_KIND_LABELS[kind]} 전표 저장`}
        </button>
        <a href={href('/vouchers')}>취소</a>
      </div>
    </form>
  )
}

/**
 * 위탁 정산 줄: 미정산 부수가 여러 공급률로 출고됐으면 공급률별 부수를 알려 준다.
 * 입력한 판매 보고 수량이 첫 공급률의 부수를 넘으면 경고 (줄을 나눠 입력하도록 안내).
 */
function RateMix({ lots, quantity }: { lots: ConsignmentLot[] | undefined; quantity: string }) {
  const rates = lotsByRate(lots ?? [])
  if (rates.length < 2) return null
  const qty = Number(quantity.replace(/,/g, '')) || 0
  const over = qty > rates[0].quantity
  return (
    <div className={over ? 'line-warning' : 'muted small'}>
      출고 공급률: {rates.map((r) => `${formatRateInput(r.supplyRateBp)}% ${r.quantity.toLocaleString('ko-KR')}부`).join(', ')}
      {over && ` · ${formatRateInput(rates[0].supplyRateBp)}% 부수를 넘습니다. 공급률이 다른 부수는 정산 전표를 나눠 입력하세요`}
    </div>
  )
}
