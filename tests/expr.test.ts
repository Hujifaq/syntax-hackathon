import { expect, it } from 'vitest'
import { evaluate, parseExpr } from '../src/compiler/expr.ts'

const scope = { count: 3, name: 'Ana', todos: [], todo: { done: false }, value: 7 }
it.each([
  ['2 + 3 * 4', 14], ['(2 + 3) * -4', -20], ['12 / 2 % 4', 2],
  ['count is at least 3 and name is not ""', true],
  ['count is more than 2 and count is less than 4', true],
  ['no or count is at most 2 and yes', false],
  ['not todo.done and todos is empty', true],
  ['todos.length is 0 ? value : 1', 7],
  ["no ? 1 : yes ? 'ok' : 'bad'", 'ok'],
  ['{text: name, done: no}', { text: 'Ana', done: false }],
])('evaluates %s', (source, expected) => {
  expect(evaluate(parseExpr(source as string), scope)).toEqual(expected)
})

it('preserves expression and operand locations', () => {
  const expr = parseExpr(' count + 2', { line: 3, col: 5, start: 30, end: 40 })
  expect(expr.loc).toEqual({ line: 3, col: 6, start: 31, end: 40 })
  expect(expr.args[1].loc.start).toBe(39)
})

it.each(['', 'a()', '(1 + 2', 'name.', 'x ? y', 'a +', 'a.constructor', 'a = 1'])(
  'rejects malformed or unsupported input %s', source => expect(() => parseExpr(source)).toThrow(),
)
