/** 입력값이 업무 규칙을 어겼을 때 던지는 오류. 화면은 errors 목록을 보여 준다 */
export class ValidationError extends Error {
  readonly errors: string[]

  constructor(errors: string[]) {
    super(errors.join('\n'))
    this.name = 'ValidationError'
    this.errors = errors
  }
}

/** 찾는 데이터가 없을 때 던지는 오류 */
export class NotFoundError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NotFoundError'
  }
}
