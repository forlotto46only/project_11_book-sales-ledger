import type { ReactNode } from 'react'
import { href, menuOf, type Route } from '../app/router'

const MENUS = [
  { id: 'dashboard', label: '대시보드', path: '/' },
  { id: 'vouchers', label: '전표', path: '/vouchers' },
  { id: 'consignment', label: '위탁 현황', path: '/consignment' },
  { id: 'reports', label: '집계', path: '/reports' },
  { id: 'books', label: '도서', path: '/books' },
  { id: 'partners', label: '거래처', path: '/partners' },
] as const

/** 화면 틀: 위쪽 메뉴와 본문 */
export function Layout({
  route,
  onResetData,
  children,
}: {
  route: Route
  /** 가상 데이터 초기화 (JSON 구현체에서만 제공) */
  onResetData?: () => void
  children: ReactNode
}) {
  const current = menuOf(route)
  return (
    <div className="layout">
      <header className="topbar">
        <a className="brand" href={href('/')}>
          출판사 매출 장부
        </a>
        <nav aria-label="주 메뉴">
          <ul>
            {MENUS.map((m) => (
              <li key={m.id}>
                <a href={href(m.path)} aria-current={current === m.id ? 'page' : undefined}>
                  {m.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {onResetData && (
          <button type="button" className="link-button reset" onClick={onResetData}>
            가상 데이터 초기화
          </button>
        )}
      </header>
      <main className="content">{children}</main>
    </div>
  )
}
