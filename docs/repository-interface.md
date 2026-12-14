# 데이터 접근 계층 (리포지토리) 설계

> 상태: 확정 (2026-12-14 사용자 승인) · 작성일 2026-12-14

화면 코드는 아래 인터페이스만 사용한다. 지금은 JSON 가상 데이터 구현체를 쓰고, 이후 실제 DB/API 구현체로 **이 계층만** 교체한다.

## 1. 구조

```
화면(React 컴포넌트, 훅)
   │  useRepositories()  ← React Context로 주입
   ▼
리포지토리 인터페이스 (src/data/repositories.ts)
   ├─ JSON 구현체  (src/data/json/)   ← 지금
   └─ API 구현체   (src/data/api/)    ← 이후 교체
도메인 계산 (src/domain/)  ← 매출 인식·집계·금액 계산. 순수 함수, 데이터 출처와 무관
```

- 모든 메서드는 `Promise`를 돌려준다. JSON 구현체도 비동기로 맞춰 두어 API로 바꿀 때 화면 코드가 바뀌지 않게 한다.
- 집계 로직은 `src/domain/`의 순수 함수로 두고 테스트한다. 리포지토리는 데이터를 넣고 꺼내는 일만 한다.
- 실제 DB에서 집계를 서버가 맡게 되면 `ReportRepository` 구현체만 바꾸면 된다. JSON 구현체는 내부에서 도메인 함수를 호출한다.

## 2. 인터페이스 (초안)

```ts
export interface BookFilter { query?: string; status?: Book['status']; }
export interface PartnerFilter { query?: string; tradeType?: TradeType; channel?: Partner['channel']; active?: boolean; }
export interface VoucherFilter {
  from?: IsoDate; to?: IsoDate; partnerId?: string; bookId?: string;
  kind?: VoucherKind; tradeType?: TradeType; includeVoid?: boolean;
}

export interface BookRepository {
  list(filter?: BookFilter): Promise<Book[]>;
  get(id: string): Promise<Book | undefined>;
  create(input: Omit<Book, 'id'>): Promise<Book>;
  update(id: string, patch: Partial<Omit<Book, 'id'>>): Promise<Book>;
}

export interface PartnerRepository {
  list(filter?: PartnerFilter): Promise<Partner[]>;
  get(id: string): Promise<Partner | undefined>;
  create(input: Omit<Partner, 'id'>): Promise<Partner>;
  update(id: string, patch: Partial<Omit<Partner, 'id'>>): Promise<Partner>;
}

/** 전표 입력값: id·createdAt·amount는 저장 시 채운다 */
export type VoucherInput = DistributiveOmit<Voucher, 'id' | 'createdAt' | 'status' | 'lines'> & {
  lines: Omit<VoucherLine, 'amount'>[];
};

export interface VoucherRepository {
  list(filter?: VoucherFilter): Promise<Voucher[]>;      // 날짜 오름차순
  get(id: string): Promise<Voucher | undefined>;
  create(input: VoucherInput): Promise<Voucher>;          // 검증 실패 시 ValidationError
  void(id: string, reason?: string): Promise<Voucher>;    // 삭제 대신 취소 처리
}

export interface PeriodFilter { from: IsoDate; to: IsoDate; partnerId?: string; bookId?: string; }

export interface SalesSummary {
  firmSales: Won;            // 현매 매출 (현매 반품 차감 후)
  firmReturns: Won;          // 그중 현매 반품액 (음수)
  settledSales: Won;         // 위탁 정산 매출
  netSales: Won;             // firmSales + settledSales
  consignmentShipped: number;   // 기간 중 위탁 출고 수량
  consignmentReturned: number;  // 기간 중 위탁 반품 수량 (음수)
}

export interface ConsignmentBalance {
  partnerId: string; bookId: string;
  shipped: number; returned: number; settled: number;
  remaining: number;          // shipped + returned - settled
  remainingListValue: Won;    // 정가 기준 금액
  remainingSupplyValue: Won;  // 거래처 기본 공급률 기준 금액
}

export interface ReportRepository {
  summary(filter: PeriodFilter): Promise<SalesSummary>;
  monthly(filter: PeriodFilter): Promise<Array<{ month: string } & SalesSummary>>;   // month: YYYY-MM
  byBook(filter: PeriodFilter): Promise<Array<{ bookId: string } & SalesSummary>>;
  byPartner(filter: PeriodFilter): Promise<Array<{ partnerId: string } & SalesSummary>>;
  consignmentBalances(asOf: IsoDate, partnerId?: string): Promise<ConsignmentBalance[]>;
  returns(filter: PeriodFilter & { tradeType?: TradeType }): Promise<ReturnVoucher[]>;
}

export interface Repositories {
  books: BookRepository; partners: PartnerRepository;
  vouchers: VoucherRepository; reports: ReportRepository;
}
```

## 3. 전표 저장 시 검증 (도메인 함수, 테스트 대상)

1. 줄이 1개 이상, 수량 0 금지. 출고·정산은 양수, 반품은 음수
2. 정가·공급률·금액은 정수. 공급률은 1~10000
3. `amount`를 `calcLineAmount`로 계산해 채운다
4. 정산 전표의 `tradeType`은 `consignment`만 허용
5. 반품에 `originVoucherId`가 있으면: 같은 거래처의 출고 전표여야 하고, 거래 방식이 같아야 하며, 원 출고 수량보다 많이 반품할 수 없다(이전 반품 누계 포함)
6. 위탁 반품·정산 후 미정산 잔량이 음수가 되면 경고(저장은 허용, 화면에서 확인)

## 4. JSON 구현체 동작

- 시작할 때 `src/data/mock/*.json`을 읽어 메모리에 올린다.
- 화면에서 입력·수정한 내용은 메모리와 브라우저 `localStorage`에 저장한다. "가상 데이터 초기화" 버튼으로 원본 JSON 상태로 되돌린다.
- 읽을 때 `schemaVersion`을 확인하고, 버전이 다르면 변환 함수를 거친다.
