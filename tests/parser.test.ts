import { expect, it } from 'vitest'
import { parse } from '../src/compiler/parser.ts'
import { counter, profile, todo } from '../src/playground/examples.ts'

it('parses the three example programs and keeps actions as source', () => {
  for (const source of [counter, profile, todo]) expect(parse(source).diagnostics).toEqual([])
  const tree = parse(counter)
  expect(tree.states[0].value).toBe(0)
  expect(tree.body[0].children[1].whens[0].statements).toEqual(['add 1 to count'])
  expect(parse(profile).styles[0].props[1].value).toContain('rgba')
  const children = parse(todo).body[0].children
  expect(children[1].boundTo).toBe('draft')
  expect(children[2].whens[0].statements).toHaveLength(2)
  expect(children[3].children[0].forEach).toEqual({ item: 'todo', list: 'todos' })
})

it('recovers on the next line after invalid input', () => {
  const tree = parse('with padding 1\nshow a heading "OK"')
  expect(tree.diagnostics[0].loc.line).toBe(1)
  expect(tree.body[0].text).toBe('OK')
})
