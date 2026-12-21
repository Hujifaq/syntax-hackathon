import { elements } from '../elements.ts'
import type { PageIR } from '../ir.ts'

/** Properties whose plain numbers are not lengths. */
export const UNITLESS = new Set(['opacity', 'line-height', 'z-index', 'flex-grow', 'flex-shrink', 'order', 'font-weight'])

/** A .syn value as CSS: bare numbers get `px` (except for unitless properties); quotes are removed. */
export function cssValue(prop: string, raw: string): string {
  const value = raw.trim()
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) return value.slice(1, -1)
  if (/^-?(\d+\.?\d*|\.\d+)$/.test(value) && !UNITLESS.has(prop) && Number(value) !== 0) return `${value}px`
  return value
}

/** Values end up in a `<style>` element or a `style` attribute, so nothing that could end the declaration or the element. */
export function isSafeCssValue(value: string): boolean {
  return value.trim() !== '' && !/[;{}<>\\\r\n]/.test(value) && !/url\s*\(|expression\s*\(|@import|javascript:/i.test(value)
}

/** `button when hovered` -> `button:hover`, `box` -> `div`, `.done` stays as it is. */
export function selectorToCss(selector: string): string {
  const hovered = /\s+when hovered$/.test(selector)
  const base = selector.replace(/\s+when hovered$/, '')
  const mapped = base.replace(/(^|\s)([a-z][a-z0-9]*)(?=$|[\s.:#])/g, (_all, space: string, word: string) => `${space}${elements.get(word) ?? word}`)
  return hovered ? `${mapped}:hover` : mapped
}

/** Readable CSS, one property per line, because the playground shows it in its CSS tab. */
export function generateCss(rules: PageIR['css']): string {
  return rules
    .filter(({ style }) => Object.keys(style).length > 0)
    .map(({ selector, style }) => `${selector} {\n${Object.entries(style).map(([p, v]) => `  ${p}: ${v};`).join('\n')}\n}`)
    .join('\n\n')
}
