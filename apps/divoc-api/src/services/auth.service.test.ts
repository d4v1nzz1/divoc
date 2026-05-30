import { describe, it, expect } from 'vitest'
import { LoginError } from './auth.service'

describe('LoginError', () => {
  it('has statusCode 401', () => {
    const err = new LoginError()
    expect(err.statusCode).toBe(401)
  })
  it('has message "Invalid credentials"', () => {
    const err = new LoginError()
    expect(err.message).toBe('Invalid credentials')
  })
  it('is an instance of Error', () => {
    expect(new LoginError()).toBeInstanceOf(Error)
  })
})
