import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compiler/index.ts'
import { parse } from '../src/compiler/parser.ts'
import { validate } from '../src/compiler/validate.ts'

const check = (source: string) => validate(parse(source))
const codes = (source: string) => check(source).map(d => d.code)
const example = (name: string) => readFileSync(`examples/${name}.syn`, 'utf8')

describe('validate', () => {
  it.each([
    ['SYN101', 'show a text "x"'],
    ['SYN101', 'page "A"\npage "B"'],
    ['SYN102', 'page "T"\nwhen clicked, toggle x'],
    ['SYN103', 'page "T"\nshow a widget'],
    ['SYN104', 'page "T"\nshow a button\n  when flying, set x to 1\nstate x is 0'],
    ['SYN201', 'page "T"\nshow a text "x" if missing'],
    ['SYN202', 'page "T"\nshow a text "{1 +}"'],
    ['SYN301', 'page "T"\nstate l is empty list\nshow an item for each x in l'],
  ])('reports %s for %j', (code, source) => {
    expect(codes(source)).toEqual([code])
  })

  it('points at the misspelled name in Counter', () => {
    expect(check(example('counter').replace('{count}', '{cout}'))).toMatchObject([{ code: 'SYN201', line: 6, col: 27 }])
  })

  it('reports three mistakes in one file, and several on one element', () => {
    expect(codes('page "T"\nshow a widget\nshow a text "{a}"\nshow a button\n  when flying, toggle b'))
      .toEqual(['SYN103', 'SYN201', 'SYN104', 'SYN201'])
    expect(codes('page "T"\nshow a text "{1 +} {a}" if b')).toEqual(['SYN202', 'SYN201', 'SYN201'])
  })

  it('checks inside an unknown element', () => {
    expect(codes('page "T"\nshow a widget\n  show a text "{a}"')).toEqual(['SYN103', 'SYN201'])
  })

  it('accepts real HTML tags but not ones that run code', () => {
    expect(compile('page "T"\nshow a nav\n  show a span "hi"').html).toContain('<nav><span>hi</span></nav>')
    expect(codes('page "T"\nshow a script "alert(1)"')).toEqual(['SYN103'])
  })

  it('knows `value` only inside a handler', () => {
    const state = 'page "T"\nstate a is ""\n'
    expect(codes(state + 'show an input\n  when typed, set a to value')).toEqual([])
    expect(codes(state + 'show a text "{value}"')).toEqual(['SYN201'])
  })

  it('checks the name after `bound to`', () => {
    expect(check('page "T"\nshow an input bound to draft')).toMatchObject([{ code: 'SYN201', col: 24 }])
  })

  it.each(['counter', 'profile', 'todo'])('finds no errors in %s', name => {
    expect(compile(example(name)).errors).toEqual([])
  })
})
