import { diag, type Diagnostic } from './diagnostics.ts'

export interface Line {
  /** 1-based line number. */
  no: number
  /** Indentation level: 2 spaces per level. */
  level: number
  /** Number of indentation characters, so columns are `indent + 1 + position in text`. */
  indent: number
  /** The line without its indentation or trailing whitespace. */
  text: string
  /** Offset of `text` in the source. */
  offset: number
}

/** Splits source into non-blank lines with indentation levels, reporting indentation and quote errors. */
export function lex(source: string, diagnostics: Diagnostic[]): Line[] {
  const lines: Line[] = []
  let lineStart = 0
  let previous = 0
  source.split('\n').forEach((rawLine, index) => {
    const no = index + 1
    const start = lineStart
    lineStart += rawLine.length + 1
    const body = rawLine.replace(/\s+$/, '')
    if (body === '') return

    const indent = body.length - body.trimStart().length
    const leading = body.slice(0, indent)
    const span = { line: no, col: 1, start, end: start + indent }
    let level = Math.floor(indent / 2)
    if (leading.includes('\t')) {
      diagnostics.push(diag('SYN001', { ...span, col: leading.indexOf('\t') + 1 }, { problem: 'tab' }))
    } else if (indent % 2 !== 0) {
      diagnostics.push(diag('SYN001', span, { problem: 'odd', spaces: indent }))
    } else if (level > previous + 1) {
      diagnostics.push(diag('SYN001', span, { problem: 'too-deep' }))
    }
    level = Math.min(level, previous + 1)
    previous = level

    const text = body.slice(indent)
    const quotes = [...text].reduce<number[]>((all, c, i) => (c === '"' ? [...all, i] : all), [])
    if (quotes.length % 2 === 1) {
      const at = quotes[quotes.length - 1]!
      diagnostics.push(diag('SYN002', { line: no, col: indent + at + 1, start: start + indent + at, end: start + indent + at + 1 }))
    }
    lines.push({ no, level, indent, text, offset: start + indent })
  })
  return lines
}
