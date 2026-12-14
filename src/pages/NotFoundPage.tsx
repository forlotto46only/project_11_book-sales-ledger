import { href } from '../app/router'

export function NotFoundPage({ path }: { path: string }) {
  return (
    <section>
      <h1>화면을 찾을 수 없습니다</h1>
      <p className="muted">{path}</p>
      <p>
        <a href={href('/')}>대시보드로 가기</a>
      </p>
    </section>
  )
}
