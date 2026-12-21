import { generateCss } from './codegen/css.ts'
import { renderHtml } from './codegen/html.ts'
import { generateJs } from './codegen/js.ts'
import { lower } from './lower.ts'
import type { GeneratedOutput, Program } from './types.ts'

export function generate(program: Program): GeneratedOutput {
  const page = lower(program)
  return { html: renderHtml(page, program.diagnostics), css: generateCss(page.css), js: generateJs(page) }
}
