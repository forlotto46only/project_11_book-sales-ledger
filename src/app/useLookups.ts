import { useCallback, useMemo } from 'react'
import { useRepositories } from '../data'
import type { Book, Partner } from '../domain/types'
import { useAsync } from './useAsync'

export interface Lookups {
  books: Book[]
  partners: Partner[]
  bookById: Map<string, Book>
  partnerById: Map<string, Partner>
  bookTitle: (id: string) => string
  partnerName: (id: string) => string
}

/** 도서·거래처 전체 목록과 ID로 찾기. 집계 표에 이름을 붙일 때 쓴다 */
export function useLookups() {
  const { books, partners } = useRepositories()
  const load = useCallback(async () => {
    const [b, p] = await Promise.all([books.list(), partners.list()])
    return { books: b, partners: p }
  }, [books, partners])
  const state = useAsync(load)
  const lookups = useMemo<Lookups | undefined>(() => {
    if (!state.data) return undefined
    const bookById = new Map(state.data.books.map((b) => [b.id, b]))
    const partnerById = new Map(state.data.partners.map((p) => [p.id, p]))
    return {
      ...state.data,
      bookById,
      partnerById,
      bookTitle: (id) => bookById.get(id)?.title ?? id,
      partnerName: (id) => partnerById.get(id)?.name ?? id,
    }
  }, [state.data])
  return { ...state, data: lookups }
}
