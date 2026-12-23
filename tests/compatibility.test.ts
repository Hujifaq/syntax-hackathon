import { expect, it } from 'vitest'
import { compile } from '../src/compiler/index.ts'
import { formatDiagnostic } from '../src/compiler/diagnostics.ts'
import { counter, profile, todo } from '../src/playground/examples.ts'

it.each(['   ', '    ', '\t'])('reports wrong indentation %j via SYN001', indent => {
  const result = compile('page "T"\r\nshow a box\r\n' + indent + 'show a text "OK"')
  expect(result.diagnostics).toMatchObject([{ code: 'SYN001', line: 3, col: 1 }])
})

it('reports one primary diagnostic for unfinished strings and keeps later lines', () => {
  const result = compile('page "unfinished\nshow a text "OK"')
  expect(result.diagnostics).toMatchObject([{ code: 'SYN002' }])
  expect(result.html).toBe('')
})

it('rejects duplicate declarations and discards incomplete property lines', () => {
  const result = compile('page "T"\nstate n is 1\nstate n is 2\nshow a box\n  with padding 5 and\n  show a text "{n}"')
  expect(result.errors.map(e => e.line)).toEqual([3, 5])
})

it('matches the shared diagnostic formatter on a misspelled state', () => {
  const source = counter.replace('{count}', '{cout}')
  const [issue] = compile(source).diagnostics!
  expect(issue).toMatchObject({ code: 'SYN201', col: 27, endCol: 31 })
  expect(formatDiagnostic(issue, source, 'counter.syn')).toContain("did you mean 'count'?")
})

it('marks the exact column after escaped quotes and on list names', () => {
  const source = 'page "T"\nshow a text "\\"Hi\\" {oops}"\nshow an item "{item}" for each item in missing keyed by item.id'
  const issues = compile(source).diagnostics!
  expect(issues.map(d => d.col)).toEqual([source.split('\n')[1].indexOf('oops') + 1, source.split('\n')[2].indexOf('missing') + 1])
})

it('keeps warnings out of errors and resolves nested loop variables', () => {
  expect(compile(todo).diagnostics).toMatchObject([{ code: 'SYN301', severity: 'warning' }])
  const source = 'page "T"\nstate items is empty list\nshow a box for each item in items keyed by item.id\n  show a text "{item.name}"'
  expect(compile(source).diagnostics).toEqual([])
})

it('isolates evaluation failures and escapes computed HTML', () => {
  const result = compile('page "T"\nshow a text "{{toString: 1}}"')
  expect(result.diagnostics).toMatchObject([{ code: 'SYN202' }])
  expect(result.html).toBe('')
  expect(compile('page "T"\nshow a text "{yes ? \'<tag>\' : \'no\'}"').html).toContain('<p>&lt;tag&gt;</p>')
})

it.each([counter, todo, profile])('compiles every editor prefix and final example without throwing %#', source => {
  for (let end = 0; end < source.length; end++) compile(source.slice(0, end))
  expect(compile(source).errors).toEqual([])
})

it('returns no HTML for unknown variables', () => {
  const result = compile('page "T"\nshow a heading "Total: {cout * 2}"\nshow a text "OK"')
  expect(result.diagnostics).toMatchObject([{ code: 'SYN201' }])
  expect(result.html).toBe('')
})
