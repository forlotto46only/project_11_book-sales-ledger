import { PERIOD_PRESET_LABELS, type PeriodPreset } from '../app/period'
import type { PeriodState } from '../app/usePeriod'

const PRESETS = Object.keys(PERIOD_PRESET_LABELS) as PeriodPreset[]

/** 기간 고르기: 미리 정한 기간 또는 직접 지정 */
export function PeriodPicker({ state }: { state: PeriodState }) {
  const { preset, period } = state
  return (
    <div className="filters" role="group" aria-label="집계 기간">
      <label>
        기간
        <select value={preset} onChange={(e) => state.setPreset(e.target.value as PeriodPreset)}>
          {PRESETS.map((p) => (
            <option key={p} value={p}>
              {PERIOD_PRESET_LABELS[p]}
            </option>
          ))}
        </select>
      </label>
      <label>
        시작
        <input
          type="date"
          value={period.from}
          max={period.to}
          onChange={(e) => e.target.value && state.setCustom({ ...period, from: e.target.value })}
        />
      </label>
      <label>
        끝
        <input
          type="date"
          value={period.to}
          min={period.from}
          onChange={(e) => e.target.value && state.setCustom({ ...period, to: e.target.value })}
        />
      </label>
    </div>
  )
}
