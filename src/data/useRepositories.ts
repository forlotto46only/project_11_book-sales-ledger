import { useContext } from 'react'
import type { Repositories } from './repositories'
import { RepositoryContext } from './repositoryContext'

/** 화면에서 리포지토리를 꺼내 쓴다. RepositoryProvider 안에서만 호출한다 */
export function useRepositories(): Repositories {
  const repositories = useContext(RepositoryContext)
  if (!repositories) throw new Error('useRepositories는 RepositoryProvider 안에서만 쓸 수 있습니다')
  return repositories
}
