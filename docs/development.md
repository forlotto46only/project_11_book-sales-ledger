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
│   └── lib/                   # 화면과 무관한 공용 함수 (예: 금액 표기)
├── index.html
├── vite.config.ts             # Vite·Vitest 설정
└── eslint.config.js           # ESLint 설정
```

도메인 타입, 리포지토리(데이터 접근) 계층, JSON 가상 데이터 폴더는 데이터 모델이 확정된 뒤 추가합니다.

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
