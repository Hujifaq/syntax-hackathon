import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compiler/index.ts'

describe('compile', () => {
  it('does not throw on "{}"', () => {
    expect(() => compile('{}')).not.toThrow()
  })

  it.each(['counter', 'todo', 'profile'])('compiles the %s example without errors', (name) => {
    const r = compile(readFileSync(`examples/${name}.syn`, 'utf8'))
    expect(r.errors).toEqual([])
    expect(r.html).not.toBe('')
  })

  it('leaves the script out of static pages', () => {
    expect(compile(readFileSync('examples/profile.syn', 'utf8')).js).toBe('')
  })

  it('reports a missing page line and a typo in a state name', () => {
    const r = compile('state count is 0\nshow a heading "{cout}"')
    expect(r.errors.map((e) => e.code)).toEqual(['SYN101', 'SYN201'])
  })
})
