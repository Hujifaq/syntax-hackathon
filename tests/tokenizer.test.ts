import { expect, it } from 'vitest'
import { tokenize } from '../src/compiler/tokenizer.ts'

it('tracks CRLF offsets, ignores comments and closes nested blocks at EOF', () => {
  const { tokens, diagnostics } = tokenize('box\r\n  -- skip\r\n\r\n  text "a,b"\r\n    go, {x + 1}')
  expect(diagnostics).toEqual([])
  expect(tokens.map(t => t.kind)).toEqual([
    'word', 'newline', 'indent', 'word', 'text', 'newline',
    'indent', 'word', 'comma', 'expr', 'newline', 'dedent', 'dedent',
  ])
  expect(tokens[3].loc).toEqual({ line: 4, col: 3, start: 20, end: 24 })
  expect(tokens[9]).toMatchObject({ value: 'x + 1' })
})

it('reports broken indentation and delimiters without losing later lines', () => {
  const result = tokenize('a\n  b\n c "oops\nd {oops\ne')
  expect(result.diagnostics.map(d => d.loc.line)).toEqual([3, 3, 4])
  expect(result.tokens.at(-2)).toMatchObject({ value: 'e' })
})
