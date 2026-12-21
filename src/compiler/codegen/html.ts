import type { Diagnostic } from '../ast.ts'
import { diag } from '../diagnostics.ts'
import type { ElementIR, PageIR, TextPart } from '../ir.ts'
import { voidTags } from '../elements.ts'
import { evaluate } from '../expr.ts'

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

export function safeAttributeName(name: string) {
  return /^[a-z][a-z0-9-]*$/i.test(name) && !/^(on|style$|srcdoc$|srcset$|formaction$|action$)/i.test(name)
}

function safeAttribute(name: string, value: string) {
  if (!safeAttributeName(name)) return false
  if (/^(href|src)$/i.test(name)) return /^(https?:\/\/|[./#])/.test(value)
  return true
}

export function renderHtml(page: PageIR, diagnostics: Diagnostic[] = []) {
  function interpolate(parts: TextPart[]) {
    return parts.map(part => typeof part === 'string' ? part : evaluate(part.expr, page.state)).join('')
  }

  function render(node: ElementIR): string {
    try {
      return renderElement(node)
    } catch (error) {
      if (!(error instanceof TypeError || error instanceof RangeError)) throw error
      const loc = node.loc
      const issue = diag('SYN202', loc, { reason: 'Cannot evaluate this value as text or a condition' })
      diagnostics.push({ ...issue, loc })
      return ''
    }
  }

  function renderElement(node: ElementIR): string {
    const { tag } = node
    if (node.each) return ''
    // A false `if` stays in the page, hidden, so its binding can show it again later.
    const hidden = node.if && !evaluate(node.if.cond, page.state)
    const properties = Object.entries(node.attrs)
    if (node.classParts) properties.push(['class', node.classParts])
    const attrs = properties
      .map(([name, parts]) => ({ name, value: interpolate(parts) }))
      .filter(({ name, value }) => safeAttribute(name, value))
      .map(({ name, value }) => ' ' + name + '="' + escape(value) + '"')
    const styles = Object.entries(node.style).map(([name, value]) => name + ':' + value)
    if (styles.length) attrs.push(' style="' + styles.join(';') + '"')
    if (hidden) attrs.push(' hidden')
    if (node.bindId !== undefined) attrs.push(' data-b="' + node.bindId + '"')
    if (node.onId !== undefined) attrs.push(' data-on="' + node.onId + '"')
    const open = '<' + tag + attrs.join('') + '>'
    if (voidTags.has(tag)) return open
    return open + escape(interpolate(node.textParts)) + node.children.map(render).join('') + '</' + tag + '>'
  }
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + escape(page.title) +
    '</title></head><body>' + page.body.map(render).join('') + '</body></html>'
}
