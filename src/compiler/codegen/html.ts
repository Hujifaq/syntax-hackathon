import type { Program, ShowNode } from '../ast.ts'
import { elements, voidTags } from '../elements.ts'

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function safeAttribute(name: string, value: string) {
  if (!/^[a-z][a-z0-9-]*$/i.test(name) || /^(on|style$|srcdoc$|srcset$|formaction$|action$)/i.test(name)) return false
  if (/^(href|src)$/i.test(name)) return /^(https?:\/\/|[./#])/.test(value)
  return true
}

export function renderHtml(program: Program) {
  const states = new Map(program.states.map(state => [state.name, state.value]))
  function render(node: ShowNode): string {
    const tag = elements.get(node.element)
    if (!tag || node.forEach) return ''
    const styles = node.withs
      .filter(prop => /^[a-z][a-z-]*$/i.test(prop.name) && /^[\w# .%,-]+$/.test(prop.value))
      .map(({ name, value }) => name + ':' + (/^-?\d+(\.\d+)?$/.test(value) ? value + 'px' : value))
    const attrs = node.has
      .filter(prop => safeAttribute(prop.name, prop.value))
      .map(({ name, value }) => ' ' + name + '="' + escape(value) + '"')
    if (styles.length) attrs.push(' style="' + styles.join(';') + '"')
    const open = '<' + tag + attrs.join('') + '>'
    if (voidTags.has(tag)) return open
    const text = (node.text ?? '').replace(/\{(\w+)(\.length)?\}/g, (original, name, length) => {
      const value = states.get(name)
      if (value === undefined) return original
      if (!length) return String(value)
      return typeof value === 'string' || Array.isArray(value) ? String(value.length) : original
    })
    return open + escape(text) + node.children.map(render).join('') + '</' + tag + '>'
  }
  const title = escape(program.page?.title ?? '')
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + title +
    '</title></head><body>' + program.body.map(render).join('') + '</body></html>'
}
