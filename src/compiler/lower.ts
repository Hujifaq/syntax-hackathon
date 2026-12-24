import type { Loc, Program, ShowNode } from './ast.ts'
import { cssValue, isSafeCssValue, selectorToCss } from './codegen/css.ts'
import { events, tagFor } from './elements.ts'
import { parseExpr, type Expr } from './expr.ts'
import type { ElementIR, PageIR, TextPart } from './ir.ts'
import { parseStatement } from './statements.ts'
import { splitTemplate } from './template.ts'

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

/** Turns a program that `validate` found no errors in into IR. It reports nothing itself. */
export function lower(program: Program): PageIR {
  const state = Object.fromEntries(program.states.map(s => [s.name, s.value]))
  function element(node: ShowNode, outer: Set<string>): ElementIR {
    const locals = node.forEach ? new Set([...outer, node.forEach.item]) : outer
    function dependencies(expr: Expr, scope = locals) {
      const names = new Set<string>()
      const pending = [expr]
      while (pending.length) {
        const current = pending.pop()!
        if (current.op !== 'name') pending.push(...current.args)
        else if (!scope.has(String(current.value))) names.add(String(current.value))
      }
      return [...names]
    }
    const deps = new Set<string>()
    function parts(value: string, loc: Loc): TextPart[] {
      return splitTemplate(value, loc, program.source).map(part => {
        if (typeof part === 'string') return part
        const expr = parseExpr(part.src, part.loc)
        dependencies(expr).forEach(key => deps.add(key))
        return { expr, loc: expr.loc }
      })
    }
    const ir: ElementIR = {
      tag: tagFor(node.element)!, loc: node.loc, style: declarations(node.withs), bind: node.boundTo,
      attrs: Object.fromEntries(node.has.map(p => [p.name, parts(p.value, p.valueLoc ?? p.loc)])),
      textParts: parts(node.text ?? '', node.textLoc ?? node.loc),
      events: node.whens.map(handler => ({
        event: events.get(handler.event)!, loc: handler.loc, statements: handler.statements,
        ops: handler.statements.map((text, i) => parseStatement(text, handler.statementLocs[i] ?? handler.loc)),
      })),
      children: node.children.map(child => element(child, locals)), deps: [],
    }
    if (ir.attrs.class) {
      ir.classParts = ir.attrs.class
      delete ir.attrs.class
    }
    if (ir.bind) deps.add(ir.bind)
    if (node.ifCond) {
      const cond = parseExpr(node.ifCond, node.conditionLoc ?? node.loc)
      ir.if = { cond, deps: dependencies(cond) }
      ir.if.deps.forEach(key => deps.add(key))
    }
    if (node.forEach) {
      const { item, list, key } = node.forEach
      const expr = parseExpr(list, node.listLoc ?? node.loc)
      ir.each = {
        item, list: expr, key: key ? parseExpr(key, node.keyLoc ?? node.loc) : undefined,
        deps: dependencies(expr, outer),
      }
      if (ir.each.key) dependencies(ir.each.key).forEach(name => deps.add(name))
      ir.each.deps.forEach(name => deps.add(name))
    }
    ir.deps = [...deps].filter(key => Object.hasOwn(state, key))
    return ir
  }
  const body = program.body.map(node => element(node, new Set()))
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
