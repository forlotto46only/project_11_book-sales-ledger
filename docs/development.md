# 개발 안내

## 준비
- Node.js 22 이상 (`.nvmrc`에 버전 기록)
- `npm install`로 라이브러리 설치

## 폴더 구조

```
.
├── .github/workflows/ci.yml   # PR마다 자동 검사 (GitHub Actions)
├── docs/                      # 설계·진행 문서
├── public/                    # 그대로 배포되는 정적 파일
├── src/
│   ├── main.tsx               # 앱 시작점
│   ├── App.tsx                # 최상위 화면
│   ├── lib/                   # 화면과 무관한 공용 함수 (예: 금액 표기)
│   ├── domain/                # 도메인 타입·금액 계산·매출 인식·집계·전표 검증 (순수 함수)
│   └── data/
│       ├── repositories.ts    # 리포지토리 인터페이스 (화면은 이것만 사용)
│       ├── index.ts           # createAppRepositories(): 앱에서 쓸 구현체를 만든다
│       ├── RepositoryProvider.tsx, useRepositories.ts  # React Context 주입
│       ├── json/              # JSON 구현체 (메모리 + localStorage)
│       └── mock/              # JSON 가상 데이터 (books, partners, vouchers)
├── scripts/
│   └── generate-mock-data.ts  # 가상 데이터 생성 (npm run generate:mock)
├── index.html
├── vite.config.ts             # Vite·Vitest 설정
└── eslint.config.js           # ESLint 설정
```

## 가상 데이터 다시 만들기

`npm run generate:mock`을 실행하면 `src/data/mock/*.json`을 다시 만듭니다. 시드가 고정된 난수를 써서 몇 번을 실행해도 같은 결과가 나옵니다.
생성 규칙을 바꾸면 `npm test`의 `src/data/mock/mockData.test.ts`가 데이터 기준(규모, 기간, 반품 연결, 위탁 잔량)을 검증합니다.

## 품질 검사

| 검사 | 명령 | 확인하는 것 |
| --- | --- | --- |
| 타입 검사 | `npm run typecheck` | 타입 오류 (TypeScript) |
| 린트 | `npm run lint` | 코드 규칙 위반 (ESLint) |
| 테스트 | `npm test` | `src/**/*.test.ts(x)` 테스트 (Vitest) |
| 빌드 | `npm run build` | 배포용 파일이 만들어지는지 |

테스트 파일은 대상 파일 옆에 `이름.test.ts`로 둡니다. 예: `src/lib/format.ts` ↔ `src/lib/format.test.ts`.

## CI
- `.github/workflows/ci.yml`이 PR을 열거나 갱신할 때마다, 그리고 `main`에 푸시될 때 위 네 가지 검사를 차례로 실행합니다.
- 모두 성공해야 PR을 병합합니다 (자동 병합 규칙은 [CLAUDE.md](../CLAUDE.md) 참고).
