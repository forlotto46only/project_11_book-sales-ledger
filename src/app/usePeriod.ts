import { useMemo, useState } from 'react'
import { presetPeriod, toIsoDate, type Period, type PeriodPreset } from './period'

export interface PeriodState {
  preset: PeriodPreset
  period: Period
  setPreset: (preset: PeriodPreset) => void
  setCustom: (period: Period) => void
}

/** 화면별 집계 기간 상태. 기본은 최근 12개월 */
export function usePeriod(initial: Exclude<PeriodPreset, 'custom'> = 'last12Months'): PeriodState {
  const [preset, setPresetState] = useState<PeriodPreset>(initial)
  const [custom, setCustomState] = useState<Period>(() => presetPeriod(initial, toIsoDate(new Date())))

  const period = useMemo(
    () => (preset === 'custom' ? custom : presetPeriod(preset, toIsoDate(new Date()))),
    [preset, custom],
  )

  return {
    preset,
    period,
    setPreset: (next) => {
      if (next === 'custom') setCustomState(period)
      setPresetState(next)
    },
    setCustom: (next) => {
      setCustomState(next)
      setPresetState('custom')
    },
  }
}
