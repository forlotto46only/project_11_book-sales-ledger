import { VOUCHER_KIND_LABELS } from '../app/labels'
import { href } from '../app/router'
import type { VoucherKind } from '../domain/types'

/** 전표 입력 화면 (다음 작업에서 구현) */
export function VoucherFormPage({ kind }: { kind: VoucherKind }) {
  return (
    <section>
      <h1>{VOUCHER_KIND_LABELS[kind]} 입력</h1>
      <p className="muted">입력 화면은 준비 중입니다.</p>
      <p>
        <a href={href('/vouchers')}>전표 목록으로</a>
      </p>
    </section>
  )
}
