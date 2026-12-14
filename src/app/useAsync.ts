import { useCallback, useEffect, useState } from 'react'

export interface AsyncState<T> {
  /** 가장 최근에 받은 값. 다시 불러오는 동안에는 이전 값을 그대로 보여 준다 */
  data: T | undefined
  error: unknown
  loading: boolean
  /** 같은 조건으로 다시 불러온다 */
  reload: () => void
}

/**
 * 리포지토리에서 데이터를 비동기로 불러온다.
 * load는 useCallback으로 감싸서 넘긴다. load가 바뀌면 다시 불러온다.
 */
export function useAsync<T>(load: () => Promise<T>): AsyncState<T> {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<{
    source: () => Promise<T>
    version: number
    data?: T
    error?: unknown
  }>()

  useEffect(() => {
    let cancelled = false
    load().then(
      (data) => {
        if (!cancelled) setResult({ source: load, version, data })
      },
      (error: unknown) => {
        if (!cancelled) setResult((prev) => ({ source: load, version, data: prev?.data, error }))
      },
    )
    return () => {
      cancelled = true
    }
  }, [load, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const current = result?.source === load && result.version === version
  return {
    data: result?.data,
    error: current ? result?.error : undefined,
    loading: !current,
    reload,
  }
}
