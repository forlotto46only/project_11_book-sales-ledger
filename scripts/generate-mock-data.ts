/**
 * JSON 가상 데이터 생성 스크립트.
 * 실행: npm run generate:mock  → src/data/mock/*.json 을 다시 만든다.
 *
 * - 시드가 고정된 난수를 써서 언제 실행해도 같은 결과가 나온다.
 * - 모든 이름·ISBN은 가상이다. ISBN은 979-11-9999 로 시작하고 체크숫자가 맞는다.
 * - 기간: 2025-12-01 ~ 2026-11-30 (최근 1년)
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { calcLineAmount } from '../src/domain/money.ts'
import { isbn13CheckDigit } from '../src/domain/isbn.ts'
import type {
  Book,
  Partner,
  TradeType,
  Voucher,
  VoucherKind,
  VoucherLine,
} from '../src/domain/types.ts'

const PERIOD_FROM = '2025-12-01'
const PERIOD_TO = '2026-11-30'
const OUT_OF_PRINT_AFTER = '2026-05-31'

// ---- 난수 (mulberry32, 고정 시드) ----
let seed = 20261214
function rand(): number {
  seed = (seed + 0x6d2b79f5) | 0
  let t = seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1))
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]
const chance = (p: number) => rand() < p
function sample<T>(list: readonly T[], n: number): T[] {
  const copy = [...list]
  const out: T[] = []
  while (out.length < n && copy.length > 0) out.push(copy.splice(Math.floor(rand() * copy.length), 1)[0])
  return out
}

// ---- 날짜 ----
const toDate = (s: string) => new Date(`${s}T00:00:00Z`)
const fmt = (d: Date) => d.toISOString().slice(0, 10)
function addDays(s: string, days: number): string {
  const d = toDate(s)
  d.setUTCDate(d.getUTCDate() + days)
  return fmt(d)
}
function lastDayOfMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return fmt(new Date(Date.UTC(y, m, 0)))
}
function weekdayIn(month: string): string {
  const last = Number(lastDayOfMonth(month).slice(8))
  for (;;) {
    const date = `${month}-${String(int(1, last)).padStart(2, '0')}`
    const day = toDate(date).getUTCDay()
    if (day !== 0 && day !== 6) return date
  }
}
const MONTHS: string[] = []
for (let d = toDate(PERIOD_FROM); fmt(d) <= PERIOD_TO; d.setUTCMonth(d.getUTCMonth() + 1)) {
  MONTHS.push(fmt(d).slice(0, 7))
}

// ---- 도서 50종 ----
const SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍']
const GIVEN = ['서윤', '하람', '지온', '도하', '은솔', '태린', '시우', '라온', '다현', '유건', '소이', '재희', '한결', '이안', '나래', '세아', '로운', '가온', '봄', '새벽']
const ADJ = ['바다의', '겨울', '작은', '느린', '푸른', '오래된', '보이지 않는', '열두 번째', '잃어버린', '내일의', '조용한', '마지막', '두 번째', '먼 곳의', '빛나는']
const NOUN = ['정원', '편지', '도서관', '지도', '항해', '계절', '식탁', '골목', '온도', '문장', '기차', '등대', '서랍', '산책', '여름밤', '이웃', '섬', '숲']
const TOPICS = ['회계', '데이터 분석', '글쓰기', '통계', '마케팅', '심리학', '세계사', '철학', '경제학', '디자인', '프로그래밍', '건축']
const PRACTICAL_FORMS = ['처음 배우는 ', '한 권으로 끝내는 ', '일하는 사람의 ', '다시 쓰는 ']
const KIDS = ['달토끼의 소풍', '구름 빵집', '꼬마 등대지기', '방귀 공룡 뚜뚜', '숲속 우체국', '용감한 양말', '별을 세는 고양이', '모래성 탐험대']

function makeAuthor(): string {
  return pick(SURNAMES) + pick(GIVEN)
}
function makePrice(min: number, max: number): number {
  return int(min, max) * 1000 + pick([0, 500, 800])
}

const titles = new Set<string>()
function uniqueTitle(make: () => string): string {
  for (;;) {
    const t = make()
    if (!titles.has(t)) {
      titles.add(t)
      return t
    }
  }
}

const books: Book[] = []
for (let i = 1; i <= 50; i++) {
  let title: string
  let listPrice: number
  if (i % 6 === 0) {
    title = uniqueTitle(() => pick(KIDS))
    listPrice = makePrice(9, 13)
  } else if (i % 3 === 0) {
    title = uniqueTitle(() => pick(PRACTICAL_FORMS) + pick(TOPICS))
    listPrice = makePrice(18, 37)
  } else {
    title = uniqueTitle(() => `${pick(ADJ)} ${pick(NOUN)}`)
    listPrice = makePrice(13, 19)
  }
  // 앞 30종은 기간 전에 발행, 뒤 20종은 기간 중 신간
  const publishedOn =
    i <= 30
      ? `${int(2019, 2025)}-${String(int(1, 11)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`
      : `${MONTHS[Math.min(10, Math.floor(((i - 31) * 11) / 20))]}-${String(int(1, 20)).padStart(2, '0')}`
  const first12 = `979119999${String(i).padStart(3, '0')}`
  books.push({
    id: `BK${String(i).padStart(4, '0')}`,
    isbn: `979-11-9999-${String(i).padStart(3, '0')}-${isbn13CheckDigit(first12)}`,
    title,
    author: makeAuthor(),
    listPrice,
    publishedOn,
    // 오래된 4종은 절판 (2026-06부터 출고 없음)
    status: [3, 8, 14, 22].includes(i) ? 'outOfPrint' : 'active',
  })
}

// ---- 거래처 20곳 ----
type Size = 'small' | 'medium' | 'large'
const PARTNER_SPECS: Array<[string, Partner['channel'], TradeType, Size]> = [
  ['구름다리서점', 'bookstore', 'consignment', 'medium'],
  ['새벽별책방', 'bookstore', 'consignment', 'small'],
  ['오솔길문고', 'bookstore', 'consignment', 'medium'],
  ['물결서림', 'bookstore', 'firm', 'small'],
  ['책그늘 본점', 'bookstore', 'consignment', 'large'],
  ['책그늘 역전점', 'bookstore', 'consignment', 'medium'],
  ['들꽃책방', 'bookstore', 'firm', 'small'],
  ['고래등서점', 'bookstore', 'consignment', 'medium'],
  ['한밤의서재', 'bookstore', 'firm', 'small'],
  ['바람개비북스', 'online', 'firm', 'large'],
  ['책숲온라인', 'online', 'consignment', 'large'],
  ['페이지몰', 'online', 'firm', 'large'],
  ['북마루닷컴', 'online', 'consignment', 'medium'],
  ['읽기쉼표', 'online', 'firm', 'medium'],
  ['별책부록마켓', 'online', 'consignment', 'small'],
  ['누리도서유통', 'wholesaler', 'firm', 'large'],
  ['한빛나래물류', 'wholesaler', 'firm', 'large'],
  ['동녘책유통', 'wholesaler', 'consignment', 'medium'],
  ['남쪽바다도서', 'wholesaler', 'firm', 'medium'],
  ['너른들북센터', 'wholesaler', 'firm', 'small'],
]
const RATE_RANGE: Record<Partner['channel'], [number, number]> = {
  bookstore: [6500, 7300],
  online: [6000, 6500],
  wholesaler: [5500, 6000],
}
const INACTIVE_AFTER: Record<string, string> = { PT009: '2026-08-31' }
const partners: Partner[] = PARTNER_SPECS.map(([name, channel, tradeType], idx) => {
  const id = `PT${String(idx + 1).padStart(3, '0')}`
  const [min, max] = RATE_RANGE[channel]
  const partner: Partner = {
    id,
    name,
    channel,
    defaultTradeType: tradeType,
    defaultSupplyRateBp: int(min / 50, max / 50) * 50,
    active: !(id in INACTIVE_AFTER),
  }
  if (id in INACTIVE_AFTER) partner.memo = `${INACTIVE_AFTER[id]} 거래 종료`
  return partner
})
const sizeOf = new Map(PARTNER_SPECS.map(([, , , size], idx) => [`PT${String(idx + 1).padStart(3, '0')}`, size]))

// ---- 전표 ----
interface Draft {
  tmpId: number
  kind: VoucherKind
  tradeType: TradeType
  date: string
  partnerId: string
  lines: Omit<VoucherLine, 'amount'>[]
  originTmpId?: number
  settlementPeriod?: { from: string; to: string }
  void?: boolean
  memo?: string
}
let tmpSeq = 0
const drafts: Draft[] = []

function availableBooks(date: string): Book[] {
  return books.filter(
    (b) => b.publishedOn <= date && !(b.status === 'outOfPrint' && date > OUT_OF_PRINT_AFTER),
  )
}

const SHIPMENTS_PER_MONTH: Record<Size, [number, number]> = { small: [0, 2], medium: [1, 3], large: [2, 5] }
const QTY_RANGE: Record<Partner['channel'], [number, number]> = {
  bookstore: [2, 15],
  online: [10, 50],
  wholesaler: [20, 80],
}

for (const partner of partners) {
  const size = sizeOf.get(partner.id)!
  for (const month of MONTHS) {
    const n = int(...SHIPMENTS_PER_MONTH[size])
    for (let k = 0; k < n; k++) {
      const date = weekdayIn(month)
      if (INACTIVE_AFTER[partner.id] && date > INACTIVE_AFTER[partner.id]) continue
      const pool = availableBooks(date)
      // 신간(최근 90일 발행)은 더 자주 나가게 한다
      const recent = pool.filter((b) => b.publishedOn >= addDays(date, -90))
      const chosen = new Set(sample(pool, int(1, 5)))
      for (const b of recent) if (chance(0.6)) chosen.add(b)
      const [qMin, qMax] = QTY_RANGE[partner.channel]
      const lines = [...chosen].map((book) => {
        const isNew = book.publishedOn >= addDays(date, -90)
        // 5% 확률로 건별 공급률 변경 (행사·특판)
        const rate = chance(0.05)
          ? partner.defaultSupplyRateBp + pick([-500, -300, -200, 200])
          : partner.defaultSupplyRateBp
        return {
          bookId: book.id,
          quantity: int(qMin, qMax) * (isNew ? 2 : 1),
          listPrice: book.listPrice,
          supplyRateBp: rate,
        }
      })
      lines.sort((a, b) => (a.bookId < b.bookId ? -1 : 1))
      drafts.push({ tmpId: ++tmpSeq, kind: 'shipment', tradeType: partner.defaultTradeType, date, partnerId: partner.id, lines })
    }
  }
}

// 반품 후보: 출고 10~90일 뒤, 원 출고 줄과 연결
for (const shipment of [...drafts]) {
  if (!chance(shipment.tradeType === 'consignment' ? 0.25 : 0.12)) continue
  let date = addDays(shipment.date, int(10, 90))
  while ([0, 6].includes(toDate(date).getUTCDay())) date = addDays(date, 1)
  if (date > PERIOD_TO) continue
  const indexes = sample(shipment.lines.map((_, i) => i), int(1, Math.min(2, shipment.lines.length)))
  indexes.sort((a, b) => a - b)
  const lines = indexes.map((i) => {
    const o = shipment.lines[i]
    return {
      bookId: o.bookId,
      quantity: -int(1, Math.max(1, Math.ceil(o.quantity * 0.3))),
      listPrice: o.listPrice,
      supplyRateBp: o.supplyRateBp,
      originLineIndex: i,
    }
  })
  drafts.push({
    tmpId: ++tmpSeq,
    kind: 'return',
    tradeType: shipment.tradeType,
    date,
    partnerId: shipment.partnerId,
    lines,
    originTmpId: shipment.tmpId,
  })
}

// 날짜 순으로 위탁 잔량을 따라가며 반품 수량을 잔량 안으로 맞추고, 월말 정산을 만든다
const KIND_ORDER: Record<VoucherKind, number> = { shipment: 0, return: 1, settlement: 2 }
drafts.sort((a, b) => (a.date === b.date ? KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.tmpId - b.tmpId : a.date < b.date ? -1 : 1))
const balance = new Map<string, number>()
const key = (p: string, b: string) => `${p}|${b}`
const finalDrafts: Draft[] = []
let cursor = 0
for (const month of MONTHS) {
  const monthEnd = lastDayOfMonth(month)
  while (cursor < drafts.length && drafts[cursor].date <= monthEnd) {
    const d = drafts[cursor++]
    if (d.tradeType === 'consignment') {
      if (d.kind === 'return') {
        d.lines = d.lines
          .map((l) => ({ ...l, quantity: -Math.min(-l.quantity, balance.get(key(d.partnerId, l.bookId)) ?? 0) }))
          .filter((l) => l.quantity < 0)
        if (d.lines.length === 0) continue
      }
      for (const l of d.lines) balance.set(key(d.partnerId, l.bookId), (balance.get(key(d.partnerId, l.bookId)) ?? 0) + l.quantity)
    }
    finalDrafts.push(d)
  }
  // 월말 위탁 정산: 거래처가 보고한 판매분(잔량의 30~70%)
  for (const partner of partners) {
    if (partner.defaultTradeType !== 'consignment') continue
    const lines: Draft['lines'] = []
    for (const book of books) {
      const remaining = balance.get(key(partner.id, book.id)) ?? 0
      const sold = Math.floor((remaining * int(30, 70)) / 100)
      if (sold <= 0) continue
      lines.push({ bookId: book.id, quantity: sold, listPrice: book.listPrice, supplyRateBp: partner.defaultSupplyRateBp })
      balance.set(key(partner.id, book.id), remaining - sold)
    }
    if (lines.length === 0) continue
    finalDrafts.push({
      tmpId: ++tmpSeq,
      kind: 'settlement',
      tradeType: 'consignment',
      date: monthEnd,
      partnerId: partner.id,
      lines,
      settlementPeriod: { from: `${month}-01`, to: monthEnd },
    })
  }
}

// 반품이 없는 현매 출고 3건은 입력 오류로 취소 처리
const referenced = new Set(finalDrafts.map((d) => d.originTmpId).filter(Boolean))
for (const d of sample(finalDrafts.filter((d) => d.kind === 'shipment' && d.tradeType === 'firm' && !referenced.has(d.tmpId)), 3)) {
  d.void = true
  d.memo = '입력 오류로 취소'
}

// ID 부여 (연도별 일련번호)
const idByTmp = new Map<number, string>()
const seqByYear = new Map<string, number>()
for (const d of finalDrafts) {
  const year = d.date.slice(0, 4)
  const seq = (seqByYear.get(year) ?? 0) + 1
  seqByYear.set(year, seq)
  idByTmp.set(d.tmpId, `VC-${year}-${String(seq).padStart(5, '0')}`)
}

const vouchers: Voucher[] = finalDrafts.map((d): Voucher => {
  const id = idByTmp.get(d.tmpId)!
  const common = {
    date: d.date,
    partnerId: d.partnerId,
  }
  const rest = {
    lines: d.lines.map((l) => ({ ...l, amount: calcLineAmount(l.listPrice, l.supplyRateBp, l.quantity) })),
    status: d.void ? ('void' as const) : ('active' as const),
    ...(d.memo ? { memo: d.memo } : {}),
    createdAt: `${d.date}T${String(int(9, 18)).padStart(2, '0')}:${String(int(0, 59)).padStart(2, '0')}:00+09:00`,
  }
  if (d.kind === 'settlement') {
    return { id, kind: 'settlement', tradeType: 'consignment', ...common, settlementPeriod: d.settlementPeriod!, ...rest }
  }
  if (d.kind === 'return') {
    return { id, kind: 'return', tradeType: d.tradeType, ...common, originVoucherId: idByTmp.get(d.originTmpId!)!, ...rest }
  }
  return { id, kind: 'shipment', tradeType: d.tradeType, ...common, ...rest }
})

// ---- 저장: 항목 하나를 한 줄로 써서 변경 내역을 보기 쉽게 한다 ----
function envelope(items: unknown[]): string {
  return `{\n  "schemaVersion": 1,\n  "items": [\n${items.map((i) => `    ${JSON.stringify(i)}`).join(',\n')}\n  ]\n}\n`
}
const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'mock')
writeFileSync(join(outDir, 'books.json'), envelope(books))
writeFileSync(join(outDir, 'partners.json'), envelope(partners))
writeFileSync(join(outDir, 'vouchers.json'), envelope(vouchers))

const count = (k: VoucherKind) => vouchers.filter((v) => v.kind === k).length
console.log(
  `도서 ${books.length}종, 거래처 ${partners.length}곳, 전표 ${vouchers.length}건 ` +
    `(출고 ${count('shipment')}, 반품 ${count('return')}, 정산 ${count('settlement')})`,
)
