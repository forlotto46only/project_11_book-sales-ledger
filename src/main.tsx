import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { createAppRepositories, RepositoryProvider } from './data'

const root = createRoot(document.getElementById('root')!)

async function start() {
  try {
    const repositories = await createAppRepositories()
    const resetData = async () => {
      if (!window.confirm('입력한 내용을 모두 지우고 처음 가상 데이터로 되돌릴까요?')) return
      await repositories.reset()
      window.location.reload()
    }
    root.render(
      <StrictMode>
        <RepositoryProvider repositories={repositories}>
          <App onResetData={resetData} />
        </RepositoryProvider>
      </StrictMode>,
    )
  } catch (error) {
    root.render(
      <main className="content">
        <h1>데이터를 불러오지 못했습니다</h1>
        <pre>{error instanceof Error ? error.message : String(error)}</pre>
      </main>,
    )
  }
}

void start()
