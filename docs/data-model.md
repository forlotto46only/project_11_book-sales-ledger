# 데이터 모델 설계

> 상태: 확정 (2026-12-14 사용자 승인) · 작성일 2026-12-14

출판사 매출 장부 앱의 데이터 모델과 JSON 스키마를 정의한다. 화면은 이 모델을 [리포지토리 계층](repository-interface.md)을 통해서만 사용한다.

## 1. 기본 원칙

| 항목 | 규칙 |
|---|---|
| 금액 | 원 단위 **정수**(`number`, 정수만 허용). 부동소수점 계산 금지 |
| 공급률 | **만분율 정수**(basis point). `6500` = 65.00%, `6050` = 60.50% |
| 매출액 | `정가 × 공급률 × 수량`, 계산식과 반올림은 `calcLineAmount` 한곳에서만 정의 |
| 반올림 | 전표 줄(라인)마다 **원 미만 버림**(절사). 합계는 버림된 줄 금액의 합 |
| 부가세 | 도서는 면세. 세액 필드를 두지 않고 공급가 = 매출액 |
| 날짜 | `YYYY-MM-DD` 문자열(현지 날짜, 시간대 없음) |
| ID | 접두어가 붙은 문자열. 도서 `BK0001`, 거래처 `PT001`, 전표 `VC-2026-00001` |
| 삭제 | 전표는 지우지 않고 `status: "void"`(취소)로 표시해 기록을 남긴다 |

### 매출액 계산 (단일 정의)

```ts
// src/domain/money.ts (예정)
export function calcLineAmount(listPrice: number, supplyRateBp: number, quantity: number): number {
  // 정수 연산 후 원 미만 버림. 음수 수량(반품)은 0 방향으로 버림해 출고와 대칭이 되게 한다.
  return Math.trunc((listPrice * supplyRateBp * quantity) / 10000);
}
```

예: 정가 ₩15,000, 공급률 65.00%(6500), 10부 → ₩97,500 / 반품 −2부 → −₩19,500

정수 범위: 정가 ₩1,000,000 × 10000 × 수량 100,000 = 10^15 로 `Number.MAX_SAFE_INTEGER`(약 9×10^15) 안에 든다.

## 2. 엔터티

### 2.1 도서 (Book)

| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | string | `BK0001` |
| `isbn` | string | ISBN-13 (가상 데이터는 체크숫자까지 유효한 가상 번호, 접두 `979-11-9999`) |
| `title` | string | 서명 |
| `author` | string | 저자 |
| `listPrice` | number | 정가(원) |
| `publishedOn` | string | 발행일 |
| `status` | `"active" \| "outOfPrint"` | 판매 중 / 절판 |

### 2.2 거래처 (Partner)

| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | string | `PT001` |
| `name` | string | 가상 거래처명 |
| `channel` | `"bookstore" \| "online" \| "wholesaler"` | 오프라인 서점 / 온라인몰 / 도매 |
| `defaultTradeType` | `"firm" \| "consignment"` | 기본 거래 방식 (현매 / 위탁) |
| `defaultSupplyRateBp` | number | 기본 공급률(만분율) |
| `active` | boolean | 거래 중 여부 |
| `memo` | string? | 비고 |

### 2.3 전표 (Voucher) — 출고·반품·위탁 정산을 한 장부에

모든 거래는 **전표** 한 종류로 기록하고 `kind`로 구분한다. 한 곳에 모여 있어 기간별 집계와 거래처별 원장 조회가 단순해진다.

| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | string | `VC-2026-00001` |
| `kind` | `"shipment" \| "return" \| "settlement"` | 출고 / 반품 / 위탁 정산 |
| `tradeType` | `"firm" \| "consignment"` | 현매 / 위탁 (정산 전표는 항상 `consignment`) |
| `date` | string | 거래일 (정산은 거래처 판매 보고일) |
| `partnerId` | string | 거래처 |
| `originVoucherId` | string? | 반품: 원 출고 전표 (권장, 필수 아님) |
| `settlementPeriod` | `{ from, to }`? | 정산: 거래처 판매 보고 대상 기간 |
| `lines` | `VoucherLine[]` | 품목 줄 (1개 이상) |
| `status` | `"active" \| "void"` | 정상 / 취소 |
| `memo` | string? | 비고 |
| `createdAt` | string | 입력 시각(ISO 8601) |

**전표 줄 (VoucherLine)**

| 필드 | 타입 | 설명 |
|---|---|---|
| `bookId` | string | 도서 |
| `quantity` | number | 수량. 출고·정산은 양수, **반품은 음수** |
| `listPrice` | number | 거래 당시 정가 (도서 정가가 바뀌어도 과거 전표 유지) |
| `supplyRateBp` | number | 이 줄의 공급률. 거래처 기본값으로 채우고 건별 수정 가능 |
| `amount` | number | `calcLineAmount(...)` 결과. 반품은 음수 |
| `originLineIndex` | number? | 반품: 원 출고 전표의 몇 번째 줄인지 |

`amount`는 계산값이지만 저장한다(입력 당시 금액을 장부로 남기기 위함). 저장·불러오기 시 `calcLineAmount`로 다시 계산해 다르면 검증 오류로 처리한다.

## 3. 매출 인식 규칙

| 전표 \ 거래 방식 | 현매 (`firm`) | 위탁 (`consignment`) |
|---|---|---|
| 출고 (`shipment`) | **매출 확정 +** | 위탁 재고 + (매출 아님) |
| 반품 (`return`) | **매출 −** (음수 매출) | 위탁 재고 − (매출 아님) |
| 위탁 정산 (`settlement`) | — (해당 없음) | **매출 확정 +**, 위탁 재고 − |

- **현매 매출** = 현매 출고 금액 + 현매 반품 금액(음수)
- **위탁 정산 매출** = 정산 전표 금액
- **순매출** = 현매 매출 + 위탁 정산 매출
- **미정산 위탁 잔량** (거래처 × 도서별) = 위탁 출고 수량 + 위탁 반품 수량(음수) − 정산 수량
  - 금액은 정가 기준(`잔량 × 현재 정가`)과 공급가 기준(`현재 정가 × 원 위탁 출고 공급률`) 두 가지로 보여 준다.
    공급가는 잔량을 남은 출고 묶음(선입선출)으로 나눠 묶음별로 계산해 더하고, 묶음으로 설명되지 않는 수량은 거래처 기본 공급률로 계산한다. 위탁 정산 공급률 규칙과 같게 하기 위함([decisions.md](decisions.md)).
  - 잔량이 음수가 되는 전표(출고보다 많이 반품·정산)는 입력 시 경고한다.
- `status: "void"` 전표는 모든 집계에서 뺀다.

## 4. JSON 파일 구성

가상 데이터는 `src/data/mock/` 아래 세 파일로 둔다. 모든 파일은 버전 필드를 가진 봉투(envelope) 형태로, 이후 구조가 바뀌면 `schemaVersion`으로 변환한다.

```
src/data/mock/books.json      { "schemaVersion": 1, "items": Book[] }
src/data/mock/partners.json   { "schemaVersion": 1, "items": Partner[] }
src/data/mock/vouchers.json   { "schemaVersion": 1, "items": Voucher[] }
```

예시 (`vouchers.json` 일부):

```json
{
  "schemaVersion": 1,
  "items": [
    {
      "id": "VC-2026-00001", "kind": "shipment", "tradeType": "consignment",
      "date": "2026-01-05", "partnerId": "PT003", "status": "active",
      "createdAt": "2026-01-05T10:00:00+09:00",
      "lines": [
        { "bookId": "BK0001", "quantity": 20, "listPrice": 18000, "supplyRateBp": 6000, "amount": 216000 }
      ]
    },
    {
      "id": "VC-2026-00002", "kind": "return", "tradeType": "consignment",
      "date": "2026-02-10", "partnerId": "PT003", "originVoucherId": "VC-2026-00001", "status": "active",
      "createdAt": "2026-02-10T10:00:00+09:00",
      "lines": [
        { "bookId": "BK0001", "quantity": -3, "listPrice": 18000, "supplyRateBp": 6000, "amount": -32400, "originLineIndex": 0 }
      ]
    },
    {
      "id": "VC-2026-00003", "kind": "settlement", "tradeType": "consignment",
      "date": "2026-02-28", "partnerId": "PT003", "settlementPeriod": { "from": "2026-02-01", "to": "2026-02-28" },
      "status": "active", "createdAt": "2026-02-28T10:00:00+09:00",
      "lines": [
        { "bookId": "BK0001", "quantity": 12, "listPrice": 18000, "supplyRateBp": 6000, "amount": 129600 }
      ]
    }
  ]
}
```

위 예에서 PT003의 BK0001 미정산 위탁 잔량은 20 − 3 − 12 = **5부**, 위탁 정산 매출은 **₩129,600**이다.

## 5. TypeScript 타입 (초안)

```ts
export type TradeType = 'firm' | 'consignment';
export type VoucherKind = 'shipment' | 'return' | 'settlement';
export type Won = number;        // 원 단위 정수
export type RateBp = number;     // 만분율 정수 (6500 = 65.00%)
export type IsoDate = string;    // YYYY-MM-DD

export interface Book {
  id: string; isbn: string; title: string; author: string;
  listPrice: Won; publishedOn: IsoDate; status: 'active' | 'outOfPrint';
}

export interface Partner {
  id: string; name: string; channel: 'bookstore' | 'online' | 'wholesaler';
  defaultTradeType: TradeType; defaultSupplyRateBp: RateBp; active: boolean; memo?: string;
}

export interface VoucherLine {
  bookId: string; quantity: number; listPrice: Won; supplyRateBp: RateBp; amount: Won;
  originLineIndex?: number;
}

interface VoucherBase {
  id: string; date: IsoDate; partnerId: string; lines: VoucherLine[];
  status: 'active' | 'void'; memo?: string; createdAt: string;
}
export interface ShipmentVoucher extends VoucherBase { kind: 'shipment'; tradeType: TradeType; }
export interface ReturnVoucher extends VoucherBase { kind: 'return'; tradeType: TradeType; originVoucherId?: string; }
export interface SettlementVoucher extends VoucherBase {
  kind: 'settlement'; tradeType: 'consignment'; settlementPeriod: { from: IsoDate; to: IsoDate };
}
export type Voucher = ShipmentVoucher | ReturnVoucher | SettlementVoucher;

export interface JsonEnvelope<T> { schemaVersion: 1; items: T[]; }
```

## 6. 가상 데이터 기준

- 도서 약 50종: 정가 ₩9,000~₩38,000(백 원 단위), 일부 절판 포함
- 거래처 약 20곳: 오프라인 서점·온라인몰·도매 혼합, 현매 약 절반·위탁 약 절반, 공급률 55%~75%
- 최근 1년치 전표(2025-12 ~ 2026-11): 출고 → 일부 반품(원 출고 연결) → 위탁 거래처는 월말 정산
- 실제 상호·인명·ISBN은 쓰지 않는다. ISBN은 체크숫자가 맞는 가상 번호를 생성한다.

## 7. 범위 밖 (이후 검토)

- 창고 재고(입고·제작 부수), 미수금·입금 관리, 거래명세서 출력, 사용자 권한
