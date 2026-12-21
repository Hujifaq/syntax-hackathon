import type { Loc } from './ast.ts'
import { parseExpr, type Expr } from './expr.ts'
import type { StatementIR } from './ir.ts'
import { closest } from './suggest.ts'

/**
 * The command phrases allowed after `when EVENT,`. One word, one job: `add` is for numbers,
 * `append` is for lists. `join` is the word between the two parts and `valueFirst` says
 * whether the value comes first (`add 1 to count`) or the target does (`set count to 1`).
 */
export const STATEMENTS: Record<StatementIR['op'], { join?: 'to' | 'from'; valueFirst?: boolean }> = {
  set: { join: 'to' },
  add: { join: 'to', valueFirst: true },
  subtract: { join: 'from', valueFirst: true },
  toggle: {},
  append: { join: 'to', valueFirst: true },
  remove: { join: 'from', valueFirst: true },
}

/** A problem with the command itself (not with an expression inside it). */
export class StatementError extends Error {
  loc: Loc
  suggestion?: string
  constructor(message: string, loc: Loc, suggestion?: string) {
    super(message)
    this.loc = loc
    this.suggestion = suggestion
  }
}

/** Index of the first `word` that stands alone between spaces, outside quotes, braces and parentheses. */
function findWord(text: string, word: string): number {
  let depth = 0
  let quote = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (quote) {
      if (c === '\\') i++
      else if (c === quote) quote = ''
    } else if (c === '"' || c === "'") quote = c
    else if (c === '{' || c === '(') depth++
    else if (c === '}' || c === ')') depth--
    else if (depth === 0 && /\s/.test(c) && text.startsWith(word, i + 1) && /\s|^$/.test(text[i + 1 + word.length] ?? ' ')) return i
  }
  return -1
}

/** Parses one command such as `append {text: draft, done: no} to todos`. `loc` is where `text` starts. */
export function parseStatement(text: string, loc: Loc): StatementIR {
  const verb = /^\S+/.exec(text)?.[0] ?? ''
  if (!Object.hasOwn(STATEMENTS, verb)) {
    throw new StatementError(`Unknown command '${verb}'`, { ...loc, end: loc.start + verb.length }, closest(verb, Object.keys(STATEMENTS)))
  }
  const op = verb as StatementIR['op']
  const spec = STATEMENTS[op]

  /** An operand: `{count + 1}` means the expression inside the braces; `{a: 1}` is a record and stays whole. */
  function operand(from: number, to: number): Expr {
    const raw = text.slice(from, to)
    let start = from + (raw.length - raw.trimStart().length)
    let src = raw.trim()
    if (src === '') throw new StatementError(`'${verb}' is missing a value`, { ...loc, end: loc.start + verb.length })
    if (src.startsWith('{') && src.endsWith('}') && !/^\{\s*[A-Za-z_]\w*\s*:/.test(src)) {
      src = src.slice(1, -1)
      start++
    }
    return parseExpr(src, { ...loc, col: loc.col + start, start: loc.start + start, end: loc.start + start + src.length })
  }
  function assignable(e: Expr): Expr {
    if (e.op === 'name' || e.op === 'member') return e
    throw new Error('Cannot change this; use a state variable or one of its fields')
  }

  const rest = verb.length
  if (!spec.join) return { op, target: assignable(operand(rest, text.length)), loc }

  const cut = findWord(text.slice(rest), spec.join)
  if (cut < 0) throw new StatementError(`Expected '${verb} ... ${spec.join} ...'`, loc)
  const left = operand(rest, rest + cut)
  const right = operand(rest + cut + 1 + spec.join.length, text.length)
  return spec.valueFirst ? { op, value: left, target: assignable(right), loc } : { op, target: assignable(left), value: right, loc }
}
