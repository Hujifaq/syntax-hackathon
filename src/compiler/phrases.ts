import { syntaxIssue } from './ast.ts'
import { diag } from './diagnostics.ts'
import type { ErrorNode, Loc, Program, ShowNode, StyleNode, ValueNode } from './ast.ts'
import type { Token } from './tokenizer.ts'

export type Block = Program | StyleNode | ShowNode | ErrorNode

function initialValue(tokens: Token[]): ValueNode | undefined {
  const [first, second] = tokens
  if (first?.kind === 'word' && first.value === 'empty' && second?.kind === 'word'
    && second.value === 'list' && tokens.length === 2) return []
  if (tokens.length !== 1) return
  if (first.kind === 'text') return first.value
  if (first.kind !== 'word') return
  if (first.value === 'yes' || first.value === 'no') return first.value === 'yes'
  if (/^-?\d+(\.\d+)?$/.test(first.value)) return Number(first.value)
}

export function parseLine(program: Program, parent: Block, tokens: Token[], source: string): Block {
  const loc = { ...tokens[0].loc, end: tokens.at(-1)!.loc.end }
  const invalid: ErrorNode = { kind: 'error', loc }
  const fail = (message: string) => {
    const phrase = tokens[0].kind === 'word' ? tokens[0].value : ''
    if ('type' in parent && ['with', 'has', 'when'].includes(phrase)) {
      program.diagnostics.push({ ...diag('SYN102', loc, { phrase }), loc })
    } else {
      program.diagnostics.push(syntaxIssue(loc, message))
    }
    return invalid
  }
  const word = (i: number) => tokens[i]?.kind === 'word' ? tokens[i].value : undefined
  const raw = (start: number, end = tokens.length) =>
    source.slice(tokens[start].loc.start, tokens[end - 1].loc.end)
  const value = (i: number) => {
    const token = tokens[i]
    return token && 'value' in token ? token.value : undefined
  }
  const root = 'type' in parent
  if (!root && parent.kind === 'error') return invalid
  if (!root && parent.kind === 'style') {
    const name = word(0)
    const prop = value(2)
    if (!name || word(1) !== 'is' || prop === undefined || tokens.length !== 3)
      return fail('Expected property is value')
    parent.props.push({ name, value: prop, loc })
    return invalid
  }

  function page() {
    if (!root || tokens[1]?.kind !== 'text' || tokens.length !== 2) return fail('Expected page "title"')
    if (program.page) {
      program.diagnostics.push({ ...diag('SYN101', loc, { duplicate: true }), loc })
      return invalid
    }
    program.page = { kind: 'page', title: tokens[1].value, loc }
    return invalid
  }

  function state() {
    const name = word(1)
    const initial = initialValue(tokens.slice(3))
    if (!root || !name || word(2) !== 'is' || initial === undefined)
      return fail('Expected state name is value')
    if (!/^[a-zA-Z_]\w*$/.test(name) || ['yes', 'no', 'not', 'constructor', 'prototype', '__proto__'].includes(name))
      return fail('Invalid state name: ' + name)
    if (program.states.some(state => state.name === name)) return fail('Duplicate state: ' + name)
    program.states.push({ kind: 'state', name, value: initial, loc })
    return invalid
  }

  function style() {
    const selector = word(1)
    if (!root || !selector) return fail('Expected style selector')
    const node: StyleNode = { kind: 'style', selector, hover: word(2) === 'hover' || (word(2) === 'when' && word(3) === 'hovered'), props: [], loc }
    program.styles.push(node)
    return node
  }

  const container = !root && parent.kind === 'show' ? parent : undefined
  function show() {
    let i = word(1) === 'a' || word(1) === 'an' ? 2 : 1
    const element = word(i)
    if (!element) return fail('Expected element after show')
    const node: ShowNode = {
      kind: 'show', element, elementLoc: tokens[i].loc, loc,
      withs: [], has: [], whens: [], children: [],
    }
    i++
    if (tokens[i]?.kind === 'text') {
      node.textLoc = tokens[i].loc
      node.text = value(i++)
    }
    while (i < tokens.length) {
      if (word(i) === 'bound' && word(i + 1) === 'to' && word(i + 2)) {
        node.boundTo = word(i + 2)
        node.boundLoc = tokens[i + 2]!.loc
        i += 3
      } else if (word(i) === 'for' && word(i + 1) === 'each' && word(i + 2)
        && word(i + 3) === 'in' && word(i + 4)) {
        node.listLoc = tokens[i + 4].loc
        node.forEach = { item: word(i + 2)!, list: word(i + 4)! }
        i += 5
        if (word(i) === 'keyed' && word(i + 1) === 'by' && word(i + 2)) {
          node.keyLoc = tokens[i + 2].loc
          node.forEach.key = word(i + 2)
          i += 3
        } else if (word(i) === 'key' && word(i + 1)) {
          node.keyLoc = tokens[i + 1].loc
          node.forEach.key = word(i + 1)
          i += 2
        }
      } else if (word(i) === 'if' && tokens[i + 1]) {
        node.conditionLoc = tokens[i + 1].loc
        node.ifCond = raw(i + 1)
        break
      } else return fail('Unexpected show clause')
    }
    const children = container ? container.children : program.body
    children.push(node)
    return node
  }

  function properties() {
    if (!container) return fail('Indent properties under show')
    const pending: ShowNode['has'] = []
    for (let i = 1; ; i += 3) {
      const name = word(i)
      const prop = value(i + 1)
      if (!name || prop === undefined) return fail('Expected property name and value')
      pending.push({ name, value: prop, loc: tokens[i].loc, valueLoc: tokens[i + 1].loc })
      if (i + 2 === tokens.length) break
      if (word(i + 2) !== 'and') return fail('Expected and between properties')
    }
    const target = word(0) === 'with' ? container.withs : container.has
    target.push(...pending)
    return invalid
  }

  function when() {
    const event = word(1)
    if (!container || !event || tokens[2]?.kind !== 'comma') return fail('Expected when event, action')
    const statements: string[] = []
    const statementLocs: Loc[] = []
    let start = 3
    for (let i = start; i <= tokens.length; i++) {
      if (i < tokens.length && word(i) !== 'then') continue
      if (start === i) return fail('Missing action')
      statements.push(raw(start, i))
      statementLocs.push({ ...tokens[start].loc, end: tokens[i - 1].loc.end })
      start = i + 1
    }
    container.whens.push({ event, statements, statementLocs, loc })
    return invalid
  }

  const phrases = { page, state, show, style, with: properties, has: properties, when }
  const first = word(0)
  return first && Object.hasOwn(phrases, first)
    ? phrases[first as keyof typeof phrases]()
    : fail('Unknown statement')
}
