import type { Expr } from '../expr.ts'
import type { ElementIR, PageIR, StatementIR, TextPart } from '../ir.ts'
import { RUNTIME } from '../runtime.ts'
import { safeAttributeName } from './html.ts'

interface Scope {
  /** `for each` variables, which are plain JS names. */
  locals: Set<string>
  /** Inside a `when` command, where `value` means the typed text. */
  handler?: boolean
}

const BINARY: Record<string, string> = {
  and: '&&', or: '||', is: '===', 'is not': '!==', 'is more than': '>', 'is less than': '<',
  'is at least': '>=', 'is at most': '<=', '+': '+', '-': '-', '*': '*', '/': '/', '%': '%',
}

const simple = (js: string) => /^[\w$.]+$/.test(js)

/** An expression as JS. State variables are read from `s`. */
export function exprToJs(e: Expr, scope: Scope): string {
  const go = (x: Expr) => exprToJs(x, scope)
  const [a, b, c] = e.args
  switch (e.op) {
    case 'literal':
      return JSON.stringify(e.value)
    case 'name': {
      const name = String(e.value)
      if (scope.locals.has(name)) return name
      if (scope.handler && name === 'value') return '$event.target.value'
      return `s.${name}`
    }
    case 'member':
      return `${go(a!)}.${e.value}`
    case 'record':
      return `{${e.keys!.map((key, i) => `${key}: ${go(e.args[i]!)}`).join(', ')}}`
    case 'neg':
      return `(-${go(a!)})`
    case 'not': {
      const x = go(a!)
      return simple(x) ? `!${x}` : `!(${x})`
    }
    case 'is empty': {
      const x = go(a!)
      return `(${x} === "" || ${x}?.length === 0)`
    }
    case '?':
      return `(${go(a!)} ? ${go(b!)} : ${go(c!)})`
    default:
      return `(${go(a!)} ${BINARY[e.op]} ${go(b!)})`
  }
}

/** Text with `{expressions}` in it as one JS string expression: `"Count: " + s.count`. */
function templateJs(parts: TextPart[], scope: Scope): string {
  if (parts.length === 1 && typeof parts[0] !== 'string') return exprToJs(parts[0].expr, scope)
  if (parts.length === 0) return '""'
  return parts.map(part => (typeof part === 'string' ? JSON.stringify(part) : exprToJs(part.expr, scope))).join(' + ')
}

const isDynamic = (parts: TextPart[]) => parts.some(part => typeof part !== 'string')

/** A checkbox is bound through `checked`; everything else through `value`. */
function isCheckbox(el: ElementIR) {
  const type = el.attrs.type
  return type?.length === 1 && type[0] === 'checkbox'
}

/** A command as one or more JS statements. */
function statementJs(op: StatementIR, scope: Scope): string {
  const x = exprToJs(op.target, scope)
  const v = op.value ? exprToJs(op.value, scope) : ''
  switch (op.op) {
    case 'set': return `${x} = ${v};`
    case 'add': return `${x} += ${v};`
    case 'subtract': return `${x} -= ${v};`
    case 'toggle': return `${x} = !${x};`
    case 'append': return `${x}.push(${v});`
    // Only remove when found: splice(-1, 1) would drop the last item.
    case 'remove': return `{ const _i = ${x}.indexOf(${v}); if (_i >= 0) ${x}.splice(_i, 1); }`
  }
}

const indent = (text: string, by: string) => text.split('\n').map(line => by + line).join('\n')

/** The page's script: runtime, state, bindings table and handlers. Empty for pages that never change. */
export function generateJs(page: PageIR): string {
  const bindings: string[] = []
  const handlers: string[] = []
  const root: Scope = { locals: new Set() }

  /** What re-runs when the element's state changes: text, attributes, `if`, bound value, and the items of a list. */
  function bindingLines(el: ElementIR): string[] {
    const lines: string[] = []
    if (isDynamic(el.textParts)) lines.push(`el.textContent = ${templateJs(el.textParts, root)};`)
    if (el.classParts && isDynamic(el.classParts)) lines.push(`el.className = ${templateJs(el.classParts, root)};`)
    for (const [name, parts] of Object.entries(el.attrs)) {
      if (isDynamic(parts) && safeAttributeName(name)) lines.push(`attr(el, ${JSON.stringify(name)}, ${templateJs(parts, root)});`)
    }
    // Writing only on a real difference keeps the cursor where the person is typing.
    if (el.bind) {
      lines.push(isCheckbox(el)
        ? `el.checked = Boolean(s.${el.bind});`
        : `if (el.value !== String(s.${el.bind})) el.value = s.${el.bind};`)
    }
    if (el.if) lines.push(`el.hidden = !(${exprToJs(el.if.cond, root)});`)
    for (const child of el.children.filter(c => c.each)) lines.push(...eachLines(child))
    return lines
  }

  /** A `for each` element is rebuilt by its parent's binding whenever the list changes. */
  function eachLines(item: ElementIR): string[] {
    const { item: name, list } = item.each!
    const scope: Scope = { locals: new Set([name]) }
    let count = 0
    /** JS that creates `el` and its children as the variable `v`. */
    function build(el: ElementIR, v: string): string[] {
      const lines = [`const ${v} = document.createElement(${JSON.stringify(el.tag)});`]
      if (el.textParts.length) lines.push(`${v}.textContent = ${templateJs(el.textParts, scope)};`)
      if (el.classParts) lines.push(`${v}.className = ${templateJs(el.classParts, scope)};`)
      for (const [attrName, parts] of Object.entries(el.attrs)) {
        if (safeAttributeName(attrName)) lines.push(`attr(${v}, ${JSON.stringify(attrName)}, ${templateJs(parts, scope)});`)
      }
      const style = Object.entries(el.style).map(([p, val]) => `${p}:${val}`).join(';')
      if (style) lines.push(`${v}.style.cssText = ${JSON.stringify(style)};`)
      if (el.if) lines.push(`${v}.hidden = !(${exprToJs(el.if.cond, scope)});`)
      if (el.bind) lines.push(`${v}.${isCheckbox(el) ? 'checked' : 'value'} = s.${el.bind};`)
      if (el.onId !== undefined) lines.push(`${v}.dataset.on = "${el.onId}";`, `${v}.dataset.i = i;`)
      for (const child of el.children) {
        const cv = `_el${++count}`
        lines.push(...build(child, cv), `${v}.append(${cv});`)
      }
      return lines
    }
    const lines = [...build(item, '_el'), '_el.dataset.i = i;', 'return _el;']
    return [`el.replaceChildren(...${exprToJs(list, root)}.map((${name}, i) => {`, ...lines.map(line => `  ${line}`), '}));']
  }

  /** `on(...)` calls for an element. `item` is set for the repeated element of a list. */
  function handlerCalls(el: ElementIR, item?: { name: string; list: string }): string[] {
    if (el.onId === undefined) return []
    const scope: Scope = { locals: new Set(item ? [item.name] : []), handler: true }
    const prelude = item ? [`const ${item.name} = ${item.list}[el.dataset.i];`] : []
    const groups = el.events.filter(e => e.ops.length).map(e => ({
      event: e.event,
      lines: [...(e.event === 'submit' ? ['$event.preventDefault();'] : []), ...prelude, ...e.ops.map(op => statementJs(op, scope))],
    }))
    // First, so the element's own `when typed` commands already see the new value.
    if (el.bind) groups.unshift({ event: 'input', lines: [`s.${el.bind} = el.${isCheckbox(el) ? 'checked' : 'value'};`] })
    return groups.map(({ event, lines }) =>
      `on("[data-on='${el.onId}']", ${JSON.stringify(event)}, ($event, el) => {\n${indent(lines.join('\n'), '  ')}\n});`)
  }

  function visit(el: ElementIR) {
    if (el.bindId !== undefined) {
      const lines = bindingLines(el)
      const subtreeDeps = (node: ElementIR): string[] => [...node.deps, ...node.children.flatMap(subtreeDeps)]
      const deps = [...new Set([...el.deps, ...el.children.filter(c => c.each).flatMap(subtreeDeps)])]
      bindings.push(
        `  { sel: "[data-b='${el.bindId}']", deps: ${JSON.stringify(deps)}, run: (el) => {\n${indent(lines.join('\n'), '      ')}\n    } },`,
      )
    }
    handlers.push(...handlerCalls(el))
    for (const child of el.children) {
      if (!child.each) visit(child)
      else {
        const item = { name: child.each.item, list: exprToJs(child.each.list, root) }
        const walk = (node: ElementIR) => {
          handlers.push(...handlerCalls(node, item))
          node.children.forEach(walk)
        }
        walk(child)
      }
    }
  }
  page.body.forEach(visit)

  if (Object.keys(page.state).length === 0 && bindings.length === 0 && handlers.length === 0) return ''
  const state = Object.entries(page.state).map(([name, value]) => `${name}: ${JSON.stringify(value)}`).join(', ')
  const js = [
    RUNTIME,
    '',
    `const s = createState({ ${state} }, flush);`,
    `const bindings = [\n${bindings.join('\n')}\n];`,
    ...handlers,
    'flush(null);',
  ].join('\n')
  return js.replace(/<\/script/gi, '<\\/script')
}
