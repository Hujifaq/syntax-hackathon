import type { GeneratedOutput, Program } from './types.ts'

/** AST -> HTML, CSS, JS. Stub: emits nothing. */
export function generate(_program: Program): GeneratedOutput {
  return { html: '', css: '', js: '' }
}
