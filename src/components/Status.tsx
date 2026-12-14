import type { ReactNode } from 'react'

/** 불러오는 중·오류 표시. data가 준비되면 children을 그린다 */
export function Loadable<T>({
  state,
  children,
}: {
  state: { data: T | undefined; error: unknown; loading: boolean }
  children: (data: T) => ReactNode
}) {
  if (state.error) return <ErrorMessage error={state.error} />
  if (state.data === undefined) return <p className="muted">불러오는 중…</p>
  return <div className={state.loading ? 'reloading' : undefined}>{children(state.data)}</div>
}

export function ErrorMessage({ error }: { error: unknown }) {
  const lines =
    error && typeof error === 'object' && 'errors' in error && Array.isArray(error.errors)
      ? (error.errors as string[])
      : [error instanceof Error ? error.message : String(error)]
  return (
    <div className="error" role="alert">
      {lines.map((line, i) => (
        <p key={i}>{line}</p>
      ))}
    </div>
  )
}
