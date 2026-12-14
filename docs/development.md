# 개발 안내

## 준비
- Node.js 22 이상 (`.nvmrc`에 버전 기록)
- `npm install`로 라이브러리 설치

## 폴더 구조

```
.
├── .github/workflows/ci.yml   # PR마다 자동 검사 (GitHub Actions)
├── .github/workflows/deploy-pages.yml  # main 병합 시 GitHub Pages 배포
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

## 테스트 배포 (GitHub Pages)
- 주소: https://forlotto46only.github.io/project_11_book-sales-ledger/
- `.github/workflows/deploy-pages.yml`이 `main`에 병합될 때마다 빌드해서 GitHub Pages에 올립니다. Actions 탭에서 "GitHub Pages 배포"를 직접 실행할 수도 있습니다.
- 처음 한 번은 저장소 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 바꿔야 합니다.
- Pages는 `/<저장소 이름>/` 아래에서 열리므로 `vite.config.ts`에서 빌드·미리보기 때만 `base`를 `/project_11_book-sales-ledger/`로 둡니다. 저장소 이름을 바꾸면 이 값도 바꿔야 합니다. 주소는 해시(`#/…`) 방식이라 새로고침해도 404가 나지 않습니다.
- `npm run build` 후 `npm run preview`로 열면 배포본과 같은 경로(`http://localhost:4173/project_11_book-sales-ledger/`)에서 확인할 수 있습니다.
- 주의
  - 저장소가 공개라서 배포된 페이지도 주소를 아는 누구나 볼 수 있습니다. 실제 거래 데이터는 넣지 마세요.
  - 입력한 데이터는 서버가 아니라 각자 브라우저(localStorage)에 저장됩니다. 다른 컴퓨터·브라우저와 공유되지 않고, 브라우저 기록을 지우거나 "가상 데이터 초기화"를 누르면 사라집니다.
