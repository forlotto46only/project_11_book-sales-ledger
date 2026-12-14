# 출판사 매출 장부

출판사에서 도서 출고·반품·위탁 정산을 기록하고 매출을 집계하는 웹 앱입니다.
지금은 JSON 가상 데이터로 개발하고, 이후 실제 데이터(DB/API)와 연결합니다.

## 시작하기

Node.js 22 이상이 필요합니다.

```bash
npm install      # 처음 한 번: 필요한 라이브러리 설치
npm run dev      # 개발 서버 실행 → 터미널에 나오는 주소(보통 http://localhost:5173)를 브라우저로 열기
```

## 자주 쓰는 명령

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 서버 실행 (코드를 고치면 화면이 바로 바뀜) |
| `npm test` | 테스트 실행 |
| `npm run lint` | 코드 규칙 검사 (ESLint) |
| `npm run typecheck` | 타입 검사 (TypeScript) |
| `npm run build` | 배포용 파일 만들기 (`dist/` 폴더) |

## 문서

- [docs/README.md](docs/README.md): 문서 목록
- [CLAUDE.md](CLAUDE.md): 개발 규칙 요약
