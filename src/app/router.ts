/**
 * 주소의 해시(#/vouchers 등)로 화면을 고르는 간단한 라우터.
 * 별도 라이브러리 없이 동작하고, 서버 설정 없이 새로고침해도 같은 화면이 열린다.
 * 경로 목록은 docs/screen-flow.md 1장.
 */
import type { VoucherKind } from '../domain/types'

export type Route =
  | { name: 'dashboard' }
  | { name: 'vouchers' }
  | { name: 'voucherNew'; kind: VoucherKind }
  | { name: 'voucherDetail'; id: string }
  | { name: 'consignment' }
  | { name: 'reports' }
  | { name: 'books' }
  | { name: 'bookDetail'; id: string }
  | { name: 'bookForm'; id?: string }
  | { name: 'partners' }
  | { name: 'partnerDetail'; id: string }
  | { name: 'partnerForm'; id?: string }
  | { name: 'notFound'; path: string }

const NEW_KINDS: Record<string, VoucherKind> = {
  shipment: 'shipment',
  return: 'return',
  settlement: 'settlement',
}

/** "#/vouchers/new/return?x=1" 같은 해시를 경로 조각과 쿼리로 나눈다 */
export function splitHash(hash: string): { segments: string[]; query: URLSearchParams } {
  const raw = hash.replace(/^#/, '')
  const [path, search = ''] = raw.split('?', 2)
  const segments = path
    .split('/')
    .filter(Boolean)
    .map((s) => decodeURIComponent(s))
  return { segments, query: new URLSearchParams(search) }
}

export function parseRoute(hash: string): Route {
  const { segments } = splitHash(hash)
  const [first, second, third] = segments
  const path = '/' + segments.join('/')
  switch (first) {
    case undefined:
      return { name: 'dashboard' }
    case 'vouchers':
      if (second === undefined) return { name: 'vouchers' }
      if (second === 'new' && third && NEW_KINDS[third] && segments.length === 3) {
        return { name: 'voucherNew', kind: NEW_KINDS[third] }
      }
      if (second !== 'new' && segments.length === 2) return { name: 'voucherDetail', id: second }
      break
    case 'consignment':
      if (segments.length === 1) return { name: 'consignment' }
      break
    case 'reports':
      if (segments.length === 1) return { name: 'reports' }
      break
    case 'books':
      if (segments.length === 1) return { name: 'books' }
      if (segments.length === 2 && second === 'new') return { name: 'bookForm' }
      if (segments.length === 2) return { name: 'bookDetail', id: second }
      if (segments.length === 3 && third === 'edit') return { name: 'bookForm', id: second }
      break
    case 'partners':
      if (segments.length === 1) return { name: 'partners' }
      if (segments.length === 2 && second === 'new') return { name: 'partnerForm' }
      if (segments.length === 2) return { name: 'partnerDetail', id: second }
      if (segments.length === 3 && third === 'edit') return { name: 'partnerForm', id: second }
      break
  }
  return { name: 'notFound', path }
}

/** 화면 경로를 링크용 해시로 만든다. 예: href('/books', 'BK0001') → "#/books/BK0001" */
export function href(...parts: string[]): string {
  const path = parts
    .flatMap((p) => p.split('/'))
    .filter(Boolean)
    .map((s) => encodeURIComponent(s))
    .join('/')
  return `#/${path}`
}

/** 메뉴에서 이 경로가 어느 메뉴에 속하는지 */
export function menuOf(route: Route): string {
  switch (route.name) {
    case 'dashboard':
      return 'dashboard'
    case 'vouchers':
    case 'voucherNew':
    case 'voucherDetail':
      return 'vouchers'
    case 'books':
    case 'bookDetail':
    case 'bookForm':
      return 'books'
    case 'partners':
    case 'partnerDetail':
    case 'partnerForm':
      return 'partners'
    default:
      return route.name
  }
}
