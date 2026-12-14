/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages는 https://<계정>.github.io/<저장소 이름>/ 아래에서 앱을 보여 준다.
// 빌드와 미리보기(npm run preview)는 저장소 이름을 기준 경로로 쓰고, 개발 서버는 그대로 / 를 쓴다.
const PAGES_BASE = '/project_11_book-sales-ledger/'

// https://vite.dev/config/
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? PAGES_BASE : '/',
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
}))
