import type { Raw, SourceSpan } from './types.ts'

/** The span of `r.text[a..b)`. */
export function spanAt(r: Raw, a: number, b: number): SourceSpan {
  return { line: r.span.line, col: r.span.col + a, start: r.span.start + a, end: r.span.start + b }
}

/** `r.text[a..b)` with its location, not trimmed. */
export function slice(r: Raw, a: number, b = r.text.length): Raw {
  return { text: r.text.slice(a, b), span: spanAt(r, a, Math.min(b, r.text.length)) }
}

/** `r.text[a..b)` with surrounding whitespace removed and the location adjusted to match. */
export function sub(r: Raw, a: number, b = r.text.length): Raw {
  const s = r.text.slice(a, b)
  const lead = s.length - s.trimStart().length
  const text = s.trim()
  return { text, span: spanAt(r, a + lead, a + lead + text.length) }
}

/** Removes one pair of surrounding double quotes. */
export function unquote(r: Raw): Raw {
  if (r.text.length >= 2 && r.text.startsWith('"') && r.text.endsWith('"')) {
    return { text: r.text.slice(1, -1), span: spanAt(r, 1, r.text.length - 1), quoted: true }
  }
  return r
}

/**
 * Splits at the word `word` when it stands alone between spaces, ignoring text inside
 * quotes, `{...}` and `(...)`. At most `limit` pieces are returned.
 */
export function splitWord(r: Raw, word: string, limit = Infinity): Raw[] {
  const t = r.text
  const out: Raw[] = []
  let depth = 0
  let quote = ''
  let last = 0
  for (let i = 0; i < t.length && out.length < limit - 1; i++) {
    const c = t[i]!
    if (quote) {
      if (c === quote) quote = ''
    } else if (c === '"' || c === "'") quote = c
    else if (c === '{' || c === '(') depth++
    else if (c === '}' || c === ')') depth--
    else if (depth === 0 && /\s/.test(c) && t.startsWith(word, i + 1) && /\s/.test(t[i + 1 + word.length] ?? '')) {
      out.push(sub(r, last, i))
      last = i + 1 + word.length
      i = last - 1
    }
  }
  out.push(sub(r, last))
  return out
}
