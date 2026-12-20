import { describe, expect, it } from 'vitest'
import { diag, formatDiagnostic } from '../src/compiler/diagnostics.ts'

const source = `page "Counter"
state count is 0

show a box
  with padding 24
  show a heading "Count: {cout}"`

/** The span of the first `word` in `source`, as the tokenizer would report it. */
function spanOf(word: string) {
  const start = source.indexOf(word)
  const before = source.slice(0, start).split('\n')
  return { line: before.length, col: before.at(-1)!.length + 1, start, end: start + word.length }
}

describe('formatDiagnostic', () => {
  it('prints the source line, carets under the name and the hint', () => {
    const d = diag('SYN201', spanOf('cout'), { name: 'cout', suggestion: 'count' })

    expect(formatDiagnostic(d, source, 'counter.syn')).toBe(
      [
        "error SYN201: Unknown state variable 'cout'",
        '  --> counter.syn:6:27',
        '   |',
        ' 6 |   show a heading "Count: {cout}"',
        '   |                           ^^^^',
        "   = hint: did you mean 'count'?",
      ].join('\n'),
    )
  })

  it('leaves out the hint line when there is no hint', () => {
    const d = diag('SYN201', spanOf('cout'), { name: 'cout' })

    expect(formatDiagnostic(d, source, 'counter.syn')).toBe(
      [
        "error SYN201: Unknown state variable 'cout'",
        '  --> counter.syn:6:27',
        '   |',
        ' 6 |   show a heading "Count: {cout}"',
        '   |                           ^^^^',
      ].join('\n'),
    )
  })

  it('widens the gutter for two-digit line numbers', () => {
    const long = `${'\n'.repeat(11)}show a buton`
    const d = diag('SYN103', { line: 12, col: 8, start: 18, end: 23 }, { name: 'buton' })

    expect(formatDiagnostic(d, long, 'app.syn').split('\n').slice(1)).toEqual([
      '   --> app.syn:12:8',
      '    |',
      ' 12 | show a buton',
      '    |        ^^^^^',
    ])
  })
})

describe('diag', () => {
  const span = { line: 2, col: 3, start: 10, end: 10 }

  it('marks at least one character', () => {
    expect(diag('SYN101', span)).toMatchObject({ line: 2, col: 3, endLine: 2, endCol: 4 })
  })

  it('marks SYN301 as a warning', () => {
    expect(diag('SYN301', span).severity).toBe('warning')
  })

  it('words each indentation problem', () => {
    expect(diag('SYN001', span, { problem: 'odd', spaces: 3 }).message).toBe(
      'Line is indented 3 spaces; use multiples of 2',
    )
    expect(diag('SYN001', span, { problem: 'tab' }).message).toBe('Tabs are not allowed; use 2 spaces')
  })
})
