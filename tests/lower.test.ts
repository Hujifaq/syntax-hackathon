import { expect, it } from 'vitest'
import { compile } from '../src/compiler/index.ts'
import { lower } from '../src/compiler/lower.ts'
import { parse } from '../src/compiler/parser.ts'
import { counter, profile, todo } from '../src/playground/examples.ts'

it('lowers nested elements, initial state, source ranges and event phrases', () => {
  const page = lower(parse(counter))
  expect(page.state).toEqual({ count: 0 })
  const box = page.body[0]
  expect(box.tag).toBe('div')
  expect(box.style.padding).toBe('24px')
  const [heading, button] = box.children
  expect(heading.deps).toEqual(['count'])
  expect(heading.textParts[0]).toBe('Count: ')
  const part = heading.textParts[1]
  if (typeof part === 'string') throw Error('Missing expression')
  expect(counter.slice(part.loc.start, part.loc.end)).toBe('count')
  expect(button.events[0]).toMatchObject({ event: 'click', statements: ['add 1 to count'] })
})

it('preserves bindings, loop scope, attributes and conditions for later code generation', () => {
  const page = lower(parse(todo))
  const [, input, , list, empty] = page.body[0].children
  expect(input.bind).toBe('draft')
  expect(input.attrs.placeholder).toEqual(['New task'])
  expect(list.children[0].each?.item).toBe('todo')
  expect(list.children[0].deps).toEqual(['todos'])
  expect(list.children[0].classParts).toHaveLength(1)
  expect(empty.if?.deps).toEqual(['todos'])
  expect(lower(parse(profile)).body[0].classParts).toEqual(['card'])
})

it('renders computed text and evaluates initial conditions through compile()', () => {
  const source = 'page "T"\nstate n is 2\nshow a heading "{n * 3 + n}" if n is at least 2\nshow a text "hidden" if n is 0'
  const result = compile(source)
  expect(result.errors).toEqual([])
  expect(result.html).toContain('<h1 data-b="0">8</h1>')
  // A false condition keeps the element in the page, hidden, so a binding can show it later.
  expect(result.html).toContain('<p hidden data-b="1">hidden</p>')
  expect(lower(parse(source)).body[0].deps).toEqual(['n'])
})

it('returns no HTML when an expression is invalid', () => {
  const result = compile('page "T"\nshow a text "{1 +}"\nshow a heading "OK"')
  expect(result.errors).toMatchObject([{ line: 2, column: 15 }])
  expect(result.html).toBe('')
})

it('handles record literals and quoted braces in interpolations', () => {
  const result = compile(`page "T"\nshow a text "{{label: '}'}.label} {2 + 3}"`)
  expect(result.errors).toEqual([])
  expect(result.html).toContain('<p>} 5</p>')
  expect(compile('page "T"\nshow a text "{count"').errors[0].message).toContain('Unclosed expression')
})
