import { describe, expect, it } from 'vitest'
import { compile } from '../src/compiler/index.ts'

describe('compile', () => {
  it('does not throw on "{}"', () => {
    expect(() => compile('{}')).not.toThrow()
  })
})
