import { useSyncExternalStore } from 'react'
import { parseRoute, splitHash, type Route } from './router'

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

function getHash(): string {
  return window.location.hash
}

/** 현재 해시 주소. 바뀌면 다시 그린다 */
export function useHash(): string {
  return useSyncExternalStore(subscribe, getHash, () => '')
}

/** 현재 화면 경로 */
export function useRoute(): Route {
  return parseRoute(useHash())
}

/** 현재 주소의 쿼리 (#/path?a=1 의 a=1) */
export function useQuery(): URLSearchParams {
  return splitHash(useHash()).query
}
