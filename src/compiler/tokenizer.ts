import { diag } from './diagnostics.ts'
import { syntaxIssue } from './ast.ts'
import type { Diagnostic, Loc } from './ast.ts'

export type Token = (
  | { kind: 'word' | 'text' | 'expr'; value: string }
  | { kind: 'comma' | 'newline' | 'indent' | 'dedent' }
) & { loc: Loc }

export function tokenize(source: string) {
  const tokens: Token[] = []
  const diagnostics: Diagnostic[] = []
  const levels = [0]
  let offset = 0
  let line = 1
  function loc(start: number, end = start): Loc {
    return { line, col: start - offset + 1, start, end }
  }

  while (offset < source.length) {
    const lf = source.indexOf('\n', offset)
    const next = lf < 0 ? source.length : lf + 1
    const end = lf < 0 ? next : lf - Number(source[lf - 1] === '\r')
    let i = offset
    while (i < end && /\s/.test(source[i])) i++
    if (i < end && !source.startsWith('--', i)) {
      const width = i - offset
      const span = loc(offset, i)
      const problem = source.slice(offset, i).includes('\t') ? 'tab'
        : width % 2 !== 0 ? 'odd'
        : width > levels.at(-1)! + 2 ? 'too-deep' : undefined
      if (problem) {
        const issue = diag('SYN001', span, problem === 'odd' ? { problem, spaces: width } : { problem })
        diagnostics.push({ ...issue, loc: span })
      }
      if (width > levels.at(-1)!) {
        levels.push(width)
        tokens.push({ kind: 'indent', loc: loc(i) })
      } else {
        while (width < levels.at(-1)!) {
          levels.pop()
          tokens.push({ kind: 'dedent', loc: loc(i) })
        }
        if (!problem && width !== levels.at(-1)) {
          diagnostics.push(syntaxIssue(loc(offset, i), 'Indentation does not match a previous level'))
        }
      }

      while (i < end) {
        const start = i
        const ch = source[i++]
        if (/\s/.test(ch)) continue
        if (ch === ',') {
          tokens.push({ kind: 'comma', loc: loc(start, i) })
        } else if (ch === '"' || ch === '{') {
          let depth = ch === '{' ? 1 : 0
          let quote = ch === '"' ? ch : ''
          while (i < end && (quote || depth)) {
            const c = source[i++]
            if (quote) {
              if (c === '\\' && i < end) i++
              else if (c === quote) quote = ''
            } else if (c === '"' || c === "'") quote = c
            else if (c === '{') depth++
            else if (c === '}') depth--
          }
          if (quote || depth) {
            const span = loc(start, i)
            const issue = ch === '"' ? diag('SYN002', span) : diag('SYN202', span, { reason: 'Unclosed expression' })
            diagnostics.push({ ...issue, loc: span })
            break
          }
          const value = source.slice(start + 1, i - 1)
          tokens.push(ch === '"'
            ? { kind: 'text', value: value.replace(/\\(["\\])/g, '$1'), loc: loc(start, i) }
            : { kind: 'expr', value, loc: loc(start, i) })
        } else {
          while (i < end && !/[\s,{"]/.test(source[i])) i++
          tokens.push({ kind: 'word', value: source.slice(start, i), loc: loc(start, i) })
        }
      }
      tokens.push({ kind: 'newline', loc: loc(end, next) })
    }
    if (lf < 0) break
    offset = next
    line++
  }
  while (levels.length > 1) {
    levels.pop()
    tokens.push({ kind: 'dedent', loc: loc(source.length) })
  }
  return { tokens, diagnostics }
}
