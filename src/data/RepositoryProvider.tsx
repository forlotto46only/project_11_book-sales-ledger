import type { ReactNode } from 'react'
import type { Repositories } from './repositories'
import { RepositoryContext } from './repositoryContext'

export function RepositoryProvider({ repositories, children }: { repositories: Repositories; children: ReactNode }) {
  return <RepositoryContext.Provider value={repositories}>{children}</RepositoryContext.Provider>
}
