import { expect, it } from 'vitest'
import { compile } from '../src/compiler/index.ts'
import { formatDiagnostic } from '../src/compiler/diagnostics.ts'

it('combines diagnostics in source order and preserves the errors API', () => {
  const source = 'show a widget\r\nshow a text "{1 +}"\r\nwith padding 1'
  const result = compile(source)
  const issues = result.diagnostics!
  expect(issues.map(d => d.code)).toEqual(['SYN103', 'SYN202', 'SYN102'])
  expect(result.errors[0]).toEqual({ line: 1, column: 8, message: issues[0].message })
  expect(formatDiagnostic(issues[0], source, 'test.syn')).toContain('^^^^^^')
})

it('retains event hints and reports unterminated strings', () => {
  const result = compile('show a button "OK"\n  when flying, toggle done\npage "oops')
  expect(result.diagnostics?.find(d => d.code === 'SYN104')?.hint).toContain('clicked')
  expect(result.diagnostics?.some(d => d.code === 'SYN002')).toBe(true)
  expect(result.html).toContain('<button>OK</button>')
})
