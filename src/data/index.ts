/**
 * 앱에서 쓸 리포지토리를 만든다.
 * 실제 DB/API로 바꿀 때는 이 함수가 API 구현체를 돌려주게 하면 된다. 화면 코드는 그대로 둔다.
 */
import { loadMockDataset } from './json/dataset'
import { createJsonRepositories, type JsonRepositories } from './json/jsonRepositories'

export async function createAppRepositories(): Promise<JsonRepositories> {
  const seed = await loadMockDataset()
  const storage = typeof window !== 'undefined' ? window.localStorage : undefined
  return createJsonRepositories(seed, { storage })
}

export type { JsonRepositories } from './json/jsonRepositories'
export type * from './repositories'
export { RepositoryProvider } from './RepositoryProvider'
export { useRepositories } from './useRepositories'
