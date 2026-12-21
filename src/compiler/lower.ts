import { cssValue, selectorToCss } from './codegen/css.ts'
import { diag, type Diagnostic } from './diagnostics.ts'
import { exprToJs, templateToJs, type Env } from './expr.ts'
import { ELEMENTS, EVENTS, STATEMENTS } from './phrases.ts'
import { spanAt, splitWord, sub } from './source.ts'
import { closest } from './suggest.ts'
import type { BindingIR, ElementIR, ElementNode, HandlerIR, PageIR, Program, Raw } from './types.ts'

/** Stateless piece of lowering: `then`-separated command phrases -> JS statements. */
export function lowerStatements(body: Raw, env: Env): string[] {
  const lines: string[] = []
  for (const part of splitWord(body, 'then')) {
    const verb = /^\S+/.exec(part.text)?.[0] ?? ''
    const statement = STATEMENTS[verb]
    if (!statement) {
      const suggestion = closest(verb, Object.keys(STATEMENTS))
      env.diagnostics.push(diag('SYN003', spanAt(part, 0, verb.length), { suggestion }))
      continue
    }
    const args = sub(part, verb.length)
    let left = args
    let right: Raw | undefined
    if (statement.join) {
      ;[left, right] = splitWord(args, statement.join, 2) as [Raw, Raw | undefined]
      if (right === undefined) {
        env.diagnostics.push(diag('SYN003', spanAt(part, 0, part.text.length), { suggestion: undefined }))
        continue
      }
    }
    const js = (r: Raw) => exprToJs(valueOf(r), env)
    const [first, second] = statement.valueFirst ? [right!, left] : [left, right]
    // `first` is the target (X / LIST); `second` is the value, when there is one.
    lines.push(statement.js(js(first), second ? js(second) : ''))
  }
  return lines
}

/** `{count + 1}` is the expression `count + 1`; `{text: draft}` is a record and stays as it is. */
function valueOf(r: Raw): Raw {
  if (r.text.startsWith('{') && r.text.endsWith('}') && !/^\{\s*[A-Za-z_]\w*\s*:/.test(r.text)) return sub(r, 1, r.text.length - 1)
  return r
}

export function lower(program: Program): { ir: PageIR; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = []
  const stateNames = new Set(program.state.map((s) => s.name.text))
  const bindings: BindingIR[] = []
  const handlers: HandlerIR[] = []
  let nextBind = 0
  let nextOn = 0

  const envFor = (locals: Set<string>, inHandler = false): Env => ({ state: stateNames, locals, inHandler, diagnostics, deps: new Set() })

  const ir: PageIR = {
    title: program.title?.text ?? '',
    state: program.state.map(({ name, value }) => ({ name: name.text, js: exprToJs(value, envFor(new Set())) })),
    css: program.styles.map(({ selector, props }) => ({
      selector: selectorToCss(selector.text),
      decls: props.map(({ name, value }): [string, string] => [name.text, cssValue(name.text, value.text)]),
    })),
    body: [],
    bindings,
    handlers,
  }

  /** The binding of `el`, created (and numbered) the first time something needs it. */
  const bindingOf = new Map<ElementIR, { binding: BindingIR; deps: Set<string> }>()
  const ensureBinding = (el: ElementIR) => {
    let entry = bindingOf.get(el)
    if (!entry) {
      entry = { binding: { id: nextBind++, deps: [], lines: [] }, deps: new Set() }
      el.bind = entry.binding.id
      bindingOf.set(el, entry)
      bindings.push(entry.binding)
    }
    return entry
  }
  const bindLine = (el: ElementIR, line: string, deps: Set<string>) => {
    const entry = ensureBinding(el)
    entry.binding.lines.push(line)
    deps.forEach((d) => entry.deps.add(d))
    entry.binding.deps = [...entry.deps]
  }

  const checkState = (name: Raw): boolean => {
    if (stateNames.has(name.text)) return true
    diagnostics.push(diag('SYN201', name.span, { name: name.text, suggestion: closest(name.text, stateNames) }))
    return false
  }

  /** Attribute assignments for an element `target` (`el`, or the item variable of a list). */
  const attrLines = (node: ElementNode, target: string, env: Env, style: Record<string, string>, staticAttrs: Record<string, string> | undefined) => {
    const lines: string[] = []
    for (const { name, value } of node.attrs) {
      const t = templateToJs(value, env)
      if ('static' in t) {
        if (staticAttrs) staticAttrs[name.text] = t.static
        else lines.push(assign(target, name.text, JSON.stringify(t.static)))
      } else lines.push(assign(target, name.text, t.js))
    }
    if (Object.keys(style).length && !staticAttrs) {
      lines.push(`${target}.style.cssText = ${JSON.stringify(Object.entries(style).map(([p, v]) => `${p}: ${v}`).join('; '))};`)
    }
    return lines
  }
  const assign = (target: string, attr: string, js: string) =>
    attr === 'class' ? `${target}.className = ${js};` : `${target}.setAttribute(${JSON.stringify(attr)}, ${js});`

  const styleOf = (node: ElementNode) => Object.fromEntries(node.withs.map(({ name, value }) => [name.text, cssValue(name.text, value.text)]))

  const addHandlers = (el: ElementIR, node: ElementNode, locals: Map<string, string>, extra: { event: string; lines: string[] }[]) => {
    const all = [...extra]
    for (const { event, body } of node.events) {
      const domEvent = EVENTS[event.text]
      if (!domEvent) continue
      const env = envFor(new Set(locals.keys()), true)
      const prelude = [...locals].map(([name, list]) => `const ${name} = ${list}[el.dataset.i];`)
      const lines = [...(domEvent === 'submit' ? ['$event.preventDefault();'] : []), ...prelude, ...lowerStatements(body, env)]
      all.push({ event: domEvent, lines })
    }
    if (all.length === 0) return
    el.on = nextOn++
    for (const h of all) handlers.push({ id: el.on, ...h })
  }

  const lowerElement = (node: ElementNode, locals: Map<string, string>): ElementIR => {
    const el: ElementIR = { tag: ELEMENTS[node.kind.text] ?? 'div', attrs: {}, style: styleOf(node), children: [] }
    const env = envFor(new Set(locals.keys()))
    const extra: { event: string; lines: string[] }[] = []

    if (node.text) {
      const t = templateToJs(node.text, env)
      if ('static' in t) el.text = t.static
      else bindLine(el, `el.textContent = ${t.js};`, env.deps)
    }
    for (const line of attrLines(node, 'el', (env.deps = new Set(), env), {}, el.attrs)) bindLine(el, line, env.deps)
    if (node.boundTo && checkState(node.boundTo)) {
      bindLine(el, `el.value = s.${node.boundTo.text};`, new Set([node.boundTo.text]))
      extra.push({ event: 'input', lines: [`s.${node.boundTo.text} = el.value;`] })
    }
    if (node.cond) {
      const condEnv = envFor(new Set(locals.keys()))
      bindLine(el, `el.hidden = !(${exprToJs(node.cond, condEnv)});`, condEnv.deps)
    }
    addHandlers(el, node, locals, extra)

    for (const child of node.children) {
      if (child.forEach) lowerEach(el, child, locals)
      else el.children.push(lowerElement(child, locals))
    }
    return el
  }

  /** A `for each` element is rebuilt by its parent's binding whenever the list changes. */
  const lowerEach = (parent: ElementIR, node: ElementNode, locals: Map<string, string>) => {
    const { name, list } = node.forEach!
    const listEnv = envFor(new Set(locals.keys()))
    const listJs = exprToJs(list, listEnv)
    const inner = new Map(locals).set(name.text, listJs)
    const env = envFor(new Set(inner.keys()))
    const tag = ELEMENTS[node.kind.text] ?? 'div'
    const style = styleOf(node)

    const lines = [`const _el = document.createElement(${JSON.stringify(tag)});`]
    if (node.text) {
      const t = templateToJs(node.text, env)
      lines.push(`_el.textContent = ${'static' in t ? JSON.stringify(t.static) : t.js};`)
    }
    lines.push(...attrLines(node, '_el', env, style, undefined))
    const item: ElementIR = { tag, attrs: {}, style: {}, children: [] }
    addHandlers(item, node, inner, [])
    if (item.on !== undefined) lines.push(`_el.dataset.on = "${item.on}";`)
    lines.push(`_el.dataset.i = i;`, 'return _el;')
    for (const c of node.children) diagnostics.push(diag('SYN003', c.kind.span, { suggestion: undefined }))

    bindLine(parent, `el.replaceChildren(...${listJs}.map((${name.text}, i) => {\n${lines.map((l) => `  ${l}`).join('\n')}\n}));`, new Set([...listEnv.deps, ...env.deps]))
  }

  ir.body = program.body.map((node) => lowerElement(node, new Map()))
  return { ir, diagnostics }
}
