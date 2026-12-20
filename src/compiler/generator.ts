import type { GeneratedOutput, Program } from './types.ts'
import { renderHtml } from './codegen/html.ts'

export function generate(program: Program): GeneratedOutput {
  return { html: renderHtml(program), css: '', js: '' }
}
