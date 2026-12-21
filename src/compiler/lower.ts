import { diag } from './diagnostics.ts'
import { syntaxIssue, type Loc, type Program, type ShowNode } from './ast.ts'
import { cssValue, isSafeCssValue, selectorToCss } from './codegen/css.ts'
import { elements } from './elements.ts'
import { parseExpr, type Expr } from './expr.ts'
import type { ElementIR, PageIR, StatementIR, TextPart } from './ir.ts'
import { parseStatement, StatementError } from './statements.ts'
import { closest } from './suggest.ts'

const events = new Map(Object.entries({
  clicked: 'click', changed: 'change', input: 'input', typed: 'input', submitted: 'submit',
  click: 'click', change: 'change', submit: 'submit',
}))

// One set of unit rules for `with` lines and `style` blocks: bare numbers become px, except for unitless properties.
function declarations(props: ShowNode['withs']) {
  return Object.fromEntries(props
    .filter(p => /^[a-z][a-z-]*$/i.test(p.name) && isSafeCssValue(p.value))
    .map(p => [p.name, cssValue(p.name, p.value)]))
}

/** Numbers the elements in document order: `data-b` for elements a binding updates, `data-on` for those with handlers. */
function assignIds(body: ElementIR[]) {
  let bind = 0
  let on = 0
  const handles = (el: ElementIR) => el.events.some(e => e.ops.length) || el.bind !== undefined
  // A `for each` element and everything in it is built by its parent's binding, so inside one only handler ids count.
  function visit(el: ElementIR, inList: boolean) {
    inList ||= el.each !== undefined
    if (!inList && (el.deps.length || el.children.some(child => child.each))) el.bindId = bind++
    if (handles(el)) el.onId = on++
    el.children.forEach(child => visit(child, inList))
  }
  body.forEach(el => visit(el, false))
}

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
  throw Error('Unclosed expression')
}

export function lower(program: Program): PageIR {
  const state = Object.fromEntries(program.states.map(s => [s.name, s.value]))
  function element(node: ShowNode, outer: Set<string>): ElementIR[] {
    let unknownName = false
    const locals = node.forEach ? new Set([...outer, node.forEach.item]) : outer
    function dependencies(expr: Expr, scope = locals) {
      const names = new Set<string>()
      const pending = [expr]
      while (pending.length) {
        const current = pending.pop()!
        if (current.op !== 'name') {
          pending.push(...current.args)
          continue
        }
        const name = String(current.value)
        if (scope.has(name)) continue
        if (Object.hasOwn(state, name)) names.add(name)
        else {
          unknownName = true
          const { loc } = current
          const suggestion = closest(name, Object.keys(state))
          program.diagnostics.push({ ...diag('SYN201', loc, { name, suggestion }), loc })
        }
      }
      return [...names]
    }
    const tag = elements.get(node.element)
    if (!tag) return []
    let activeLoc = node.loc
    const deps = new Set<string>()
    function parts(value: string, loc: Loc): TextPart[] {
      const result: TextPart[] = []
      // Token values have already decoded escaped quotes and backslashes.
      let raw = loc.start + 1
      let decoded = 0
      function sourceOffset(index: number) {
        while (decoded < index) {
          if (program.source[raw] === '\\' && /["\\]/.test(program.source[raw + 1])) raw++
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
        activeLoc = { ...loc, col: loc.col + offset, start: loc.start + offset }
        const end = closingBrace(value, start)
        const expr = parseExpr(value.slice(start + 1, end), activeLoc)
        dependencies(expr).forEach(key => deps.add(key))
        result.push({ expr, loc: expr.loc })
        pos = end + 1
      }
      if (pos < value.length) result.push(value.slice(pos))
      return result
    }
    /** `when` commands as IR; unknown commands and unknown names are reported where they are written. */
    function statements(text: string, at: Loc): StatementIR[] {
      activeLoc = at
      try {
        const op = parseStatement(text, at)
        const scope = new Set([...locals, 'value'])
        dependencies(op.target, scope)
        if (op.value) dependencies(op.value, scope)
        return [op]
      } catch (e) {
        if (!(e instanceof StatementError)) throw e
        program.diagnostics.push({ ...diag('SYN003', e.loc, { suggestion: e.suggestion }), loc: e.loc })
        return []
      }
    }
    try {
      const ir: ElementIR = {
        tag, loc: node.loc, style: declarations(node.withs), bind: node.boundTo,
        attrs: Object.fromEntries(node.has.map(p => [p.name, parts(p.value, p.valueLoc ?? p.loc)])),
        textParts: parts(node.text ?? '', node.textLoc ?? node.loc),
        events: node.whens.flatMap(handler => {
          activeLoc = handler.loc
          const event = events.get(handler.event)
          if (!event) {
            const issue = diag('SYN104', handler.loc, { name: handler.event })
            program.diagnostics.push({ ...issue, loc: handler.loc })
            return []
          }
          const ops = handler.statements.flatMap((text, i) => statements(text, handler.statementLocs[i] ?? handler.loc))
          return { event, loc: handler.loc, statements: handler.statements, ops }
        }),
        children: node.children.flatMap(child => element(child, locals)), deps: [],
      }
      if (ir.attrs.class) {
        ir.classParts = ir.attrs.class
        delete ir.attrs.class
      }
      if (ir.bind) deps.add(ir.bind)
      if (node.ifCond) {
        activeLoc = node.conditionLoc ?? node.loc
        const cond = parseExpr(node.ifCond, activeLoc)
        ir.if = { cond, deps: dependencies(cond) }
        ir.if.deps.forEach(key => deps.add(key))
      }
      if (node.forEach) {
        const { item, list, key } = node.forEach
        activeLoc = node.listLoc ?? node.loc
        const expr = parseExpr(list, activeLoc)
        activeLoc = node.keyLoc ?? node.loc
        ir.each = { item, list: expr, key: key ? parseExpr(key, activeLoc) : undefined, deps: dependencies(expr, outer) }
        if (ir.each.key) dependencies(ir.each.key).forEach(name => deps.add(name))
        else program.diagnostics.push({ ...diag('SYN301', node.loc), loc: node.loc })
        ir.each.deps.forEach(name => deps.add(name))
        const nested = (nodes: ShowNode[]): ShowNode[] => nodes.flatMap(n => [...(n.forEach ? [n] : []), ...nested(n.children)])
        for (const inner of nested(node.children)) {
          program.diagnostics.push(syntaxIssue(inner.loc, 'A list inside a repeated item is not supported yet'))
        }
      }
      ir.deps = [...deps].filter(key => Object.hasOwn(state, key))
      return unknownName ? [] : [ir]
    } catch (e) {
      const issue = diag('SYN202', activeLoc, { reason: (e as Error).message })
      program.diagnostics.push({ ...issue, loc: activeLoc })
      return []
    }
  }
  const body = program.body.flatMap(node => element(node, new Set()))
  assignIds(body)
  return {
    title: program.page?.title ?? '',
    state,
    css: program.styles.filter(s => /^[.#]?[\w-]+$/.test(s.selector)).map(s => ({
      selector: selectorToCss(s.selector + (s.hover ? ' when hovered' : '')), style: declarations(s.props),
    })),
    body,
  }
}
