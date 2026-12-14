import type { ReactNode } from 'react'

/** 폼 칸: 이름, 입력, 칸별 오류 */
export function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && !error && <small className="muted">{hint}</small>}
      {error && <small className="line-error">{error}</small>}
    </label>
  )
}
