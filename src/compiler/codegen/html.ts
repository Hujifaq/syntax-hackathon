import { VOID_TAGS } from '../phrases.ts'
import type { ElementIR } from '../types.ts'
import { inlineStyle } from './css.ts'

const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

function printElement(el: ElementIR, depth: number): string {
  const pad = '  '.repeat(depth)
  const attrs = [
    ...(el.attrs.class === undefined ? [] : [['class', el.attrs.class]]),
    ...Object.entries(el.attrs).filter(([n]) => n !== 'class'),
    ...(Object.keys(el.style).length ? [['style', inlineStyle(el.style)]] : []),
    ...(el.bind === undefined ? [] : [['data-b', String(el.bind)]]),
    ...(el.on === undefined ? [] : [['data-on', String(el.on)]]),
  ]
    .map(([n, v]) => ` ${n}="${escapeAttr(v!)}"`)
    .join('')

  if (VOID_TAGS.has(el.tag)) return `${pad}<${el.tag}${attrs} />`
  if (el.children.length === 0) return `${pad}<${el.tag}${attrs}>${escapeText(el.text ?? '')}</${el.tag}>`
  const inner = el.children.map((c) => printElement(c, depth + 1)).join('\n')
  const text = el.text ? `${pad}  ${escapeText(el.text)}\n` : ''
  return `${pad}<${el.tag}${attrs}>\n${text}${inner}\n${pad}</${el.tag}>`
}

export function generateHtml(body: ElementIR[]): string {
  return body.map((el) => printElement(el, 0)).join('\n')
}
