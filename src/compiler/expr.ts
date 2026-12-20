import type { Loc } from './ast.ts'

export interface Expr {
  op: string
  args: Expr[]
  loc: Loc
  value?: string | number | boolean
  keys?: string[]
}

const precedence: Record<string, number> = {
  or: 2, and: 3, is: 4, 'is not': 4, 'is more than': 4, 'is less than': 4,
  'is at least': 4, 'is at most': 4, 'is empty': 4,
  '+': 5, '-': 5, '*': 6, '/': 6, '%': 6,
}

export function parseExpr(source: string, origin: Loc = { line: 1, col: 1, start: 0, end: 0 }): Expr {
  const tokens = [...source.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\d+(?:\.\d+)?|[a-zA-Z_]\w*|\S/g)]
  let cursor = 0
  const peek = () => tokens[cursor]?.[0]
  const take = () => {
    if (!peek()) throw Error('Expected an expression')
    return tokens[cursor++][0]
  }
  function expect(text: string) {
    if (take() !== text) throw Error('Expected ' + text)
  }
  function identifier(name: string) {
    if (!/^[a-zA-Z_]\w*$/.test(name) || ['__proto__', 'constructor', 'prototype'].includes(name))
      throw Error('Invalid identifier: ' + name)
    return name
  }

  function parse(min = 0): Expr {
    const start = tokens[cursor]?.index ?? source.length
    function make(op: string, args: Expr[] = [], value?: Expr['value']): Expr {
      const last = tokens[cursor - 1]
      const loc = { line: origin.line, col: origin.col + start, start: origin.start + start,
        end: origin.start + last.index + last[0].length }
      return { op, args, loc, value }
    }
    const first = take()
    let left: Expr
    if (first === '(') {
      left = parse()
      expect(')')
      left = { ...left, loc: make('group').loc }
    } else if (first === '{') {
      const keys: string[] = []
      const values: Expr[] = []
      while (peek() !== '}') {
        if (keys.length) expect(',')
        keys.push(identifier(take()))
        expect(':')
        values.push(parse())
      }
      take()
      left = { ...make('record', values), keys }
    } else if (first === '-' || first === 'not') {
      left = make(first === '-' ? 'neg' : 'not', [parse(7)])
    } else if (/^\d/.test(first)) left = make('literal', [], Number(first))
    else if (/^['"]/.test(first) && first.length > 1)
      left = make('literal', [], first.slice(1, -1).replace(/\\(.)/g, '$1'))
    else if (first === 'yes' || first === 'no') left = make('literal', [], first === 'yes')
    else left = make('name', [], identifier(first))

    while (peek()) {
      if (peek() === '.') {
        take()
        left = make('member', [left], identifier(take()))
      } else if (peek() === '?' && min <= 1) {
        take()
        const yes = parse()
        expect(':')
        left = make('?', [left, yes, parse(1)])
      } else {
        let op = peek()
        if (op === 'is') {
          const words = tokens.slice(cursor, cursor + 3).map(t => t[0])
          op = [words.join(' '), words.slice(0, 2).join(' '), 'is'].find(s => Object.hasOwn(precedence, s))!
        }
        if (!Object.hasOwn(precedence, op) || precedence[op] < min) break
        cursor += op.split(' ').length
        left = make(op, op === 'is empty' ? [left] : [left, parse(precedence[op] + 1)])
      }
    }
    return left
  }
  const expr = parse()
  if (peek()) throw Error('Unexpected token: ' + peek())
  return expr
}

// Evaluate only parsed DSL operations, including short-circuiting conditions.
export function evaluate(expr: Expr, scope: Record<string, unknown>): any {
  function visit(node: Expr): any {
    const key = String(node.value)
    const [a, b, c] = node.args
    if (node.op === 'name') return Object.hasOwn(scope, key) ? scope[key] : undefined
    if (node.op === 'literal') return node.value
    if (node.op === 'record') return Object.fromEntries(node.keys!.map((k, i) => [k, visit(node.args[i])]))
    const x = visit(a)
    switch (node.op) {
      case 'member': return x != null && Object.hasOwn(x, key) ? x[key] : undefined
      case 'neg': return -x
      case 'not': return !x
      case 'is empty': return x === '' || x?.length === 0
      case '?': return x ? visit(b) : visit(c)
      case 'and': return x && visit(b)
      case 'or': return x || visit(b)
      case 'is': return x === visit(b)
      case 'is not': return x !== visit(b)
      case 'is more than': return x > visit(b)
      case 'is less than': return x < visit(b)
      case 'is at least': return x >= visit(b)
      case 'is at most': return x <= visit(b)
      case '+': return x + visit(b)
      case '-': return x - visit(b)
      case '*': return x * visit(b)
      case '/': return x / visit(b)
      case '%': return x % visit(b)
    }
  }
  return visit(expr)
}
