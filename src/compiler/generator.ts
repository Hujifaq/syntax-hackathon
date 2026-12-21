import { generateCss } from './codegen/css.ts'
import { generateHtml } from './codegen/html.ts'
import { generateJs } from './codegen/js.ts'
import type { GeneratedOutput, PageIR } from './types.ts'

/** IR -> HTML, CSS, JS. */
export function generate(ir: PageIR): GeneratedOutput {
  return { title: ir.title, html: generateHtml(ir.body), css: generateCss(ir.css), js: generateJs(ir) }
}
