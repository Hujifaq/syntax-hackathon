import { diag, type Diagnostic } from './diagnostics.ts'
import { spanAt } from './source.ts'
import { closest } from './suggest.ts'
import type { Raw } from './types.ts'

export interface Env {
  /** Declared state variables. */
  state: Set<string>
  /** Loop variables from `for each`, which are plain JS names. */
  locals: Set<string>
  /** Inside a `when` handler, where `value` means the typed text. */
  inHandler: boolean
  diagnostics: Diagnostic[]
  /** Collects the state variables an expression reads. */
  deps: Set<string>
}

type Tok = { kind: 'num' | 'str' | 'name' | 'op' | 'end'; text: string; pos: number; end: number }

class ExprError extends Error {
  pos: number
  end: number
  constructor(reason: string, pos: number, end: number) {
    super(reason)
    this.pos = pos
    this.end = end
  }
}

const OPS = ['==', '!=', '<=', '>=', '&&', '||', '.', '?', ':', '(', ')', '{', '}', ',', '+', '-', '*', '/', '%', '!', '<', '>']

function tokenize(t: string): Tok[] {
  const toks: Tok[] = []
  for (let i = 0; i < t.length; ) {
    const rest = t.slice(i)
    let m: RegExpExecArray | null
    if (/^\s/.test(rest)) i++
    else if ((m = /^\d+(\.\d+)?/.exec(rest))) toks.push({ kind: 'num', text: m[0], pos: i, end: (i += m[0].length) })
    else if ((m = /^[A-Za-z_$][\w$]*/.exec(rest))) toks.push({ kind: 'name', text: m[0], pos: i, end: (i += m[0].length) })
    else if (rest[0] === '"' || rest[0] === "'") {
      const close = t.indexOf(rest[0], i + 1)
      if (close < 0) throw new ExprError('missing closing quote', i, t.length)
      toks.push({ kind: 'str', text: t.slice(i + 1, close), pos: i, end: close + 1 })
      i = close + 1
    } else {
      const op = OPS.find((o) => rest.startsWith(o))
      if (!op) throw new ExprError(`unexpected '${rest[0]}'`, i, i + 1)
      toks.push({ kind: 'op', text: op, pos: i, end: i + op.length })
      i += op.length
    }
  }
  toks.push({ kind: 'end', text: '', pos: t.length, end: t.length })
  return toks
}

const simple = (js: string) => /^[\w$.]+$/.test(js)
const paren = (js: string) => (simple(js) ? js : `(${js})`)

class ExprParser {
  private toks: Tok[]
  private i = 0
  private raw: Raw
  private env: Env

  constructor(raw: Raw, env: Env) {
    this.raw = raw
    this.env = env
    this.toks = tokenize(raw.text)
  }

  parseAll(): string {
    const js = this.ternary()
    const t = this.peek()
    if (t.kind !== 'end') throw new ExprError(`unexpected '${t.text}'`, t.pos, t.end)
    return js
  }

  private peek = () => this.toks[this.i]!
  private next = () => this.toks[this.i++]!
  private isOp = (text: string) => this.peek().kind === 'op' && this.peek().text === text
  private isWord = (text: string) => this.peek().kind === 'name' && this.peek().text === text
  private eat(text: string): boolean {
    if (this.isOp(text) || this.isWord(text)) {
      this.i++
      return true
    }
    return false
  }
  private expect(text: string): void {
    if (!this.eat(text)) {
      const t = this.peek()
      throw new ExprError(`expected '${text}'`, t.pos, Math.max(t.end, t.pos + 1))
    }
  }

  private ternary(): string {
    const cond = this.or()
    if (!this.eat('?')) return cond
    const a = this.ternary()
    this.expect(':')
    const b = this.ternary()
    return `${cond} ? ${a} : ${b}`
  }

  private or(): string {
    let left = this.and()
    while (this.eat('or') || this.eat('||')) left = `${paren(left)} || ${paren(this.and())}`
    return left
  }

  private and(): string {
    let left = this.not()
    while (this.eat('and') || this.eat('&&')) left = `${paren(left)} && ${paren(this.not())}`
    return left
  }

  private not(): string {
    if (this.eat('not') || this.eat('!')) return `!${paren(this.not())}`
    return this.comparison()
  }

  private comparison(): string {
    const left = this.additive()
    if (this.eat('is')) {
      const negated = this.eat('not')
      if (this.eat('empty')) return `${left}.length ${negated ? '!==' : '==='} 0`
      const order = this.eat('more') ? '>' : this.eat('less') ? '<' : undefined
      if (order) {
        this.expect('than')
        const js = `${left} ${order} ${this.additive()}`
        return negated ? `!${paren(js)}` : js
      }
      return `${left} ${negated ? '!==' : '==='} ${this.additive()}`
    }
    for (const op of ['<=', '>=', '<', '>', '==', '!=']) {
      if (this.eat(op)) return `${left} ${op === '==' ? '===' : op === '!=' ? '!==' : op} ${this.additive()}`
    }
    return left
  }

  private additive(): string {
    let left = this.multiplicative()
    while (this.isOp('+') || this.isOp('-')) {
      const op = this.next().text
      left = `${left} ${op} ${this.multiplicative()}`
    }
    return left
  }

  private multiplicative(): string {
    let left = this.unary()
    while (this.isOp('*') || this.isOp('/') || this.isOp('%')) {
      const op = this.next().text
      left = `${paren(left)} ${op} ${paren(this.unary())}`
    }
    return left
  }

  private unary(): string {
    if (this.eat('-')) return `-${paren(this.unary())}`
    return this.postfix()
  }

  private postfix(): string {
    let js = this.primary()
    while (this.eat('.')) {
      const t = this.next()
      if (t.kind !== 'name') throw new ExprError('expected a name after "."', t.pos, Math.max(t.end, t.pos + 1))
      js += `.${t.text}`
    }
    return js
  }

  private primary(): string {
    const t = this.next()
    if (t.kind === 'num') return t.text
    if (t.kind === 'str') return JSON.stringify(t.text)
    if (t.kind === 'op' && t.text === '(') {
      const inner = this.ternary()
      this.expect(')')
      return `(${inner})`
    }
    if (t.kind === 'op' && t.text === '{') return this.record()
    if (t.kind === 'name') {
      if (t.text === 'yes' || t.text === 'true') return 'true'
      if (t.text === 'no' || t.text === 'false') return 'false'
      if (t.text === 'empty') {
        this.expect('list')
        return '[]'
      }
      return this.variable(t)
    }
    throw new ExprError(t.kind === 'end' ? 'the expression ends too early' : `unexpected '${t.text}'`, t.pos, Math.max(t.end, t.pos + 1))
  }

  private record(): string {
    const fields: string[] = []
    while (!this.isOp('}')) {
      const key = this.next()
      if (key.kind !== 'name') throw new ExprError('expected a field name', key.pos, Math.max(key.end, key.pos + 1))
      this.expect(':')
      fields.push(`${key.text}: ${this.ternary()}`)
      if (!this.eat(',')) break
    }
    this.expect('}')
    return `{${fields.join(', ')}}`
  }

  private variable(t: Tok): string {
    const { env } = this
    if (env.locals.has(t.text)) return t.text
    if (env.inHandler && t.text === 'value') return '$event.target.value'
    if (!env.state.has(t.text)) {
      const suggestion = closest(t.text, [...env.state, ...env.locals])
      env.diagnostics.push(diag('SYN201', spanAt(this.raw, t.pos, t.end), { name: t.text, suggestion }))
    }
    env.deps.add(t.text)
    return `s.${t.text}`
  }
}

/** Translates one expression to JS, reporting problems into `env.diagnostics`. */
export function exprToJs(raw: Raw, env: Env): string {
  try {
    return new ExprParser(raw, env).parseAll()
  } catch (e) {
    if (!(e instanceof ExprError)) throw e
    env.diagnostics.push(diag('SYN202', spanAt(raw, e.pos, e.end), { reason: e.message }))
    return 'undefined'
  }
}

/** Translates text with `{expressions}` in it. Static text comes back as `{ static }`. */
export function templateToJs(raw: Raw, env: Env): { static: string } | { js: string } {
  const parts: (string | { js: string })[] = []
  const t = raw.text
  let literal = ''
  for (let i = 0; i < t.length; i++) {
    if (t[i] !== '{') {
      literal += t[i]
      continue
    }
    let depth = 0
    let quote = ''
    let j = i
    for (; j < t.length; j++) {
      const c = t[j]!
      if (quote) {
        if (c === quote) quote = ''
      } else if (c === '"' || c === "'") quote = c
      else if (c === '{') depth++
      else if (c === '}' && --depth === 0) break
    }
    if (j >= t.length) {
      env.diagnostics.push(diag('SYN202', spanAt(raw, i, i + 1), { reason: "missing closing '}'" }))
      literal += t.slice(i)
      break
    }
    if (literal) parts.push(literal)
    literal = ''
    const inner = { text: t.slice(i + 1, j), span: spanAt(raw, i + 1, j) }
    parts.push({ js: exprToJs(inner, env) })
    i = j
  }
  if (literal) parts.push(literal)
  if (parts.every((p) => typeof p === 'string')) return { static: parts.join('') }
  if (parts.length === 1) return { js: (parts[0] as { js: string }).js }
  return { js: parts.map((p) => (typeof p === 'string' ? JSON.stringify(p) : paren(p.js))).join(' + ') }
}
