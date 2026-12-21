import { ELEMENTS } from '../phrases.ts'
import type { CssRule } from '../types.ts'

/** Properties whose plain numbers are not lengths. */
export const UNITLESS = new Set(['opacity', 'line-height', 'z-index', 'flex-grow', 'flex-shrink', 'order', 'font-weight'])

/** A .syn value as CSS: bare numbers get `px` (except unitless properties), quotes are removed. */
export function cssValue(prop: string, raw: string): string {
  const value = raw.trim()
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) return value.slice(1, -1)
  if (/^-?(\d+\.?\d*|\.\d+)$/.test(value) && !UNITLESS.has(prop) && Number(value) !== 0) return `${value}px`
  return value
}

/** `button when hovered` -> `button:hover`, `box` -> `div`, `.done` stays as it is. */
export function selectorToCss(selector: string): string {
  const hovered = /\s+when hovered$/.test(selector)
  const base = selector.replace(/\s+when hovered$/, '')
  const mapped = base.replace(/(^|\s)([a-z][a-z0-9]*)(?=$|[\s.:#])/g, (_all, space: string, word: string) => `${space}${ELEMENTS[word] ?? word}`)
  return hovered ? `${mapped}:hover` : mapped
}

export function generateCss(rules: CssRule[]): string {
  return rules.map(({ selector, decls }) => `${selector} {\n${decls.map(([p, v]) => `  ${p}: ${v};`).join('\n')}\n}`).join('\n\n')
}

/** The value of a `style="..."` attribute. */
export function inlineStyle(style: Record<string, string>): string {
  return Object.entries(style)
    .map(([p, v]) => `${p}: ${v}`)
    .join('; ')
}
