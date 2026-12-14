/**
 * 집계 기간 고르기. 날짜는 시간대 없는 YYYY-MM-DD 문자열로 다룬다.
 */
import type { IsoDate } from '../domain/types'

export type PeriodPreset = 'thisMonth' | 'lastMonth' | 'thisYear' | 'last12Months' | 'custom'

export const PERIOD_PRESET_LABELS: Record<PeriodPreset, string> = {
  thisMonth: '이번 달',
  lastMonth: '지난달',
  thisYear: '올해',
  last12Months: '최근 12개월',
  custom: '직접 지정',
}

export interface Period {
  from: IsoDate
  to: IsoDate
}

const pad = (n: number) => String(n).padStart(2, '0')

/** 브라우저 현지 날짜를 YYYY-MM-DD로 */
export function toIsoDate(date: Date): IsoDate {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** 그 달의 마지막 날 (1~12월) */
export function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** year·month(1~12)에 months를 더한 달 */
function addMonths(year: number, month: number, months: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + months
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

/**
 * 미리 정한 기간을 날짜 범위로 바꾼다. today가 기준일이다.
 * - 이번 달·올해: 1일부터 기준일까지
 * - 지난달: 지난달 1일부터 말일까지
 * - 최근 12개월: 11달 전 1일부터 기준일까지 (이번 달 포함 12개월)
 */
export function presetPeriod(preset: Exclude<PeriodPreset, 'custom'>, today: IsoDate): Period {
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  switch (preset) {
    case 'thisMonth':
      return { from: `${year}-${pad(month)}-01`, to: today }
    case 'lastMonth': {
      const p = addMonths(year, month, -1)
      return { from: `${p.year}-${pad(p.month)}-01`, to: `${p.year}-${pad(p.month)}-${pad(lastDayOfMonth(p.year, p.month))}` }
    }
    case 'thisYear':
      return { from: `${year}-01-01`, to: today }
    case 'last12Months': {
      const p = addMonths(year, month, -11)
      return { from: `${p.year}-${pad(p.month)}-01`, to: today }
    }
  }
}

/** 기간을 "2026-01-01 ~ 2026-12-14" 형태로 */
export function formatPeriod(period: Period): string {
  return `${period.from} ~ ${period.to}`
}

/** "2026-03" → "2026년 3월" */
export function formatMonth(month: string): string {
  return `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`
}
