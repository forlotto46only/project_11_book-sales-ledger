import { useCallback, useState } from 'react'
import { bookDraftToInput, bookToDraft, emptyBookDraft, type BookDraft } from '../app/catalogForm'
import { BOOK_STATUS_LABELS } from '../app/labels'
import { toIsoDate } from '../app/period'
import { href } from '../app/router'
import { useAsync } from '../app/useAsync'
import { Field } from '../components/Field'
import { Money } from '../components/Money'
import { ErrorMessage, Loadable } from '../components/Status'
import { useRepositories } from '../data'
import { parseNonNegativeInt } from '../app/voucherForm'
import type { Book } from '../domain/types'

/** 도서 등록(id 없음)·수정(id 있음) */
export function BookFormPage({ id }: { id?: string }) {
  const { books } = useRepositories()
  const load = useCallback(async () => {
    const all = await books.list()
    const book = id ? all.find((b) => b.id === id) : undefined
    return { book, others: all.filter((b) => b.id !== id), missing: !!id && !book }
  }, [books, id])
  const state = useAsync(load)
  return (
    <section>
      <p>
        <a href={id ? href('/books', id) : href('/books')}>← {id ? '도서 상세' : '도서 목록'}</a>
      </p>
      <h1>{id ? '도서 수정' : '도서 등록'}</h1>
      <Loadable state={state}>
        {(data) =>
          data.missing ? (
            <p>도서를 찾을 수 없습니다: {id}</p>
          ) : (
            <BookForm book={data.book} others={data.others} />
          )
        }
      </Loadable>
    </section>
  )
}

function BookForm({ book, others }: { book?: Book; others: Book[] }) {
  const { books } = useRepositories()
  const [draft, setDraft] = useState<BookDraft>(() => (book ? bookToDraft(book) : emptyBookDraft(toIsoDate(new Date()))))
  const [showErrors, setShowErrors] = useState(false)
  const [saveError, setSaveError] = useState<unknown>()
  const [saving, setSaving] = useState(false)
  const { input, errors } = bookDraftToInput(draft, others)
  const shown = showErrors ? errors : {}
  const set = (patch: Partial<BookDraft>) => setDraft((d) => ({ ...d, ...patch }))
  const price = parseNonNegativeInt(draft.listPrice)

  const save = async () => {
    setShowErrors(true)
    setSaveError(undefined)
    if (!input) return
    setSaving(true)
    try {
      const saved = book ? await books.update(book.id, input) : await books.create(input)
      window.location.hash = href('/books', saved.id)
    } catch (error) {
      setSaveError(error)
      setSaving(false)
    }
  }

  return (
    <form
      className="stack-form"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      noValidate
    >
      <Field label="서명" error={shown.title}>
        <input value={draft.title} onChange={(e) => set({ title: e.target.value })} aria-invalid={!!shown.title} />
      </Field>
      <Field label="저자" error={shown.author}>
        <input value={draft.author} onChange={(e) => set({ author: e.target.value })} aria-invalid={!!shown.author} />
      </Field>
      <Field label="ISBN-13" error={shown.isbn} hint="하이픈은 넣어도 되고 빼도 됩니다. 체크숫자를 확인합니다.">
        <input
          className="mono"
          value={draft.isbn}
          onChange={(e) => set({ isbn: e.target.value })}
          aria-invalid={!!shown.isbn}
          placeholder="979-11-0000-000-0"
        />
      </Field>
      <Field label="정가(원)" error={shown.listPrice} hint={price !== undefined ? undefined : '원 단위 정수'}>
        <span className="inline">
          <input
            inputMode="numeric"
            value={draft.listPrice}
            onChange={(e) => set({ listPrice: e.target.value })}
            aria-invalid={!!shown.listPrice}
          />
          {price !== undefined && <Money amount={price} />}
        </span>
      </Field>
      {book && (
        <p className="muted">
          정가를 바꿔도 이미 저장된 전표의 금액은 그대로입니다(전표에 당시 정가가 저장됨). 미정산 위탁 잔량의 금액만 새 정가로
          계산됩니다.
        </p>
      )}
      <Field label="발행일" error={shown.publishedOn}>
        <input type="date" value={draft.publishedOn} onChange={(e) => set({ publishedOn: e.target.value })} />
      </Field>
      <Field label="상태">
        <select value={draft.status} onChange={(e) => set({ status: e.target.value as Book['status'] })}>
          {(Object.keys(BOOK_STATUS_LABELS) as Book['status'][]).map((s) => (
            <option key={s} value={s}>
              {BOOK_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </Field>
      {saveError !== undefined && <ErrorMessage error={saveError} />}
      <div className="form-footer">
        <button type="submit" className="button primary" disabled={saving}>
          {saving ? '저장 중…' : book ? '수정 저장' : '도서 등록'}
        </button>
        <a href={book ? href('/books', book.id) : href('/books')}>취소</a>
      </div>
    </form>
  )
}
