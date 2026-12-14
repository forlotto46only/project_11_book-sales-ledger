import { useCallback, useState } from 'react'
import { emptyPartnerDraft, partnerDraftToInput, partnerToDraft, type PartnerDraft } from '../app/catalogForm'
import { CHANNEL_LABELS, TRADE_TYPE_LABELS } from '../app/labels'
import { href } from '../app/router'
import { useAsync } from '../app/useAsync'
import { Field } from '../components/Field'
import { ErrorMessage, Loadable } from '../components/Status'
import { useRepositories } from '../data'
import type { Partner, TradeType } from '../domain/types'

/** 거래처 등록(id 없음)·수정(id 있음) */
export function PartnerFormPage({ id }: { id?: string }) {
  const { partners } = useRepositories()
  const load = useCallback(async () => {
    const all = await partners.list()
    const partner = id ? all.find((p) => p.id === id) : undefined
    return { partner, others: all.filter((p) => p.id !== id), missing: !!id && !partner }
  }, [partners, id])
  const state = useAsync(load)
  return (
    <section>
      <p>
        <a href={id ? href('/partners', id) : href('/partners')}>← {id ? '거래처 상세' : '거래처 목록'}</a>
      </p>
      <h1>{id ? '거래처 수정' : '거래처 등록'}</h1>
      <Loadable state={state}>
        {(data) =>
          data.missing ? (
            <p>거래처를 찾을 수 없습니다: {id}</p>
          ) : (
            <PartnerForm partner={data.partner} others={data.others} />
          )
        }
      </Loadable>
    </section>
  )
}

function PartnerForm({ partner, others }: { partner?: Partner; others: Partner[] }) {
  const { partners } = useRepositories()
  const [draft, setDraft] = useState<PartnerDraft>(() => (partner ? partnerToDraft(partner) : emptyPartnerDraft()))
  const [showErrors, setShowErrors] = useState(false)
  const [saveError, setSaveError] = useState<unknown>()
  const [saving, setSaving] = useState(false)
  const { input, errors } = partnerDraftToInput(draft, others)
  const shown = showErrors ? errors : {}
  const set = (patch: Partial<PartnerDraft>) => setDraft((d) => ({ ...d, ...patch }))

  const save = async () => {
    setShowErrors(true)
    setSaveError(undefined)
    if (!input) return
    setSaving(true)
    try {
      const saved = partner ? await partners.update(partner.id, input) : await partners.create(input)
      window.location.hash = href('/partners', saved.id)
    } catch (error) {
      setSaveError(error)
      setSaving(false)
    }
  }

  return (
    <form
      className="stack-form"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      noValidate
    >
      <Field label="거래처명" error={shown.name}>
        <input value={draft.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={!!shown.name} />
      </Field>
      <Field label="유형">
        <select value={draft.channel} onChange={(e) => set({ channel: e.target.value as Partner['channel'] })}>
          {(Object.keys(CHANNEL_LABELS) as Partner['channel'][]).map((c) => (
            <option key={c} value={c}>
              {CHANNEL_LABELS[c]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="기본 거래 방식" hint="전표 입력 때 처음 채워지는 값입니다. 전표마다 바꿀 수 있습니다.">
        <select
          value={draft.defaultTradeType}
          onChange={(e) => set({ defaultTradeType: e.target.value as TradeType })}
        >
          {(Object.keys(TRADE_TYPE_LABELS) as TradeType[]).map((t) => (
            <option key={t} value={t}>
              {TRADE_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label="기본 공급률(%)"
        error={shown.defaultSupplyRate}
        hint="예: 65, 67.5. 소수 둘째 자리까지. 전표 줄마다 바꿀 수 있습니다."
      >
        <input
          inputMode="decimal"
          value={draft.defaultSupplyRate}
          onChange={(e) => set({ defaultSupplyRate: e.target.value })}
          aria-invalid={!!shown.defaultSupplyRate}
        />
      </Field>
      {partner && (
        <p className="muted">
          기본값을 바꿔도 이미 저장된 전표는 그대로입니다. 새 공급률은 이후 전표의 초깃값으로 쓰입니다. 미정산 위탁 잔량의 공급가 금액은 원 출고 공급률로 계산하므로 바뀌지 않습니다.
        </p>
      )}
      <label className="checkbox">
        <input type="checkbox" checked={draft.active} onChange={(e) => set({ active: e.target.checked })} /> 거래 중
        (끄면 전표 입력의 거래처 목록에서 빠집니다)
      </label>
      <Field label="메모">
        <textarea rows={3} value={draft.memo} onChange={(e) => set({ memo: e.target.value })} />
      </Field>
      {saveError !== undefined && <ErrorMessage error={saveError} />}
      <div className="form-footer">
        <button type="submit" className="button primary" disabled={saving}>
          {saving ? '저장 중…' : partner ? '수정 저장' : '거래처 등록'}
        </button>
        <a href={partner ? href('/partners', partner.id) : href('/partners')}>취소</a>
      </div>
    </form>
  )
}
