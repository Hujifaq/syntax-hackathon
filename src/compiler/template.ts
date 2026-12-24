import type { Loc } from './ast.ts'

/** Literal text, or the source of one `{expression}` with its place in the file. */
export type Segment = string | { src: string; loc: Loc; closed: boolean }

// Quoted braces and nested records belong to the expression.
function closingBrace(text: string, start: number) {
  let depth = 1
  let quote = ''
  for (let i = start + 1; i < text.length; i++) {
    const ch = text[i]
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = ''
    } else if (ch === '"' || ch === "'") quote = ch
    else if (ch === '{') depth++
    else if (ch === '}' && --depth === 0) return i
  }
  return -1
}

/** Splits a quoted value into text and expressions. `loc` is the whole quoted token in `source`. */
export function splitTemplate(value: string, loc: Loc, source: string): Segment[] {
  const result: Segment[] = []
  // Token values have already decoded escaped quotes and backslashes.
  let raw = loc.start + 1
  let decoded = 0
  function sourceOffset(index: number) {
    while (decoded < index) {
      if (source[raw] === '\\' && /["\\]/.test(source[raw + 1]!)) raw++
      raw++
      decoded++
    }
    return raw
  }
  let pos = 0
  while (pos < value.length) {
    const start = value.indexOf('{', pos)
    if (start < 0) break
    if (pos < start) result.push(value.slice(pos, start))
    const offset = sourceOffset(start + 1) - loc.start
    const at = { ...loc, col: loc.col + offset, start: loc.start + offset }
    const end = closingBrace(value, start)
    if (end < 0) {
      result.push({ src: value.slice(start + 1), loc: at, closed: false })
      return result
    }
    result.push({ src: value.slice(start + 1, end), loc: at, closed: true })
    pos = end + 1
  }
  if (pos < value.length) result.push(value.slice(pos))
  return result
}
