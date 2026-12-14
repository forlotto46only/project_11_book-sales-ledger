import { createContext } from 'react'
import type { Repositories } from './repositories'

/** 화면에 리포지토리를 주입하는 React Context. RepositoryProvider로 감싸서 쓴다 */
export const RepositoryContext = createContext<Repositories | null>(null)
