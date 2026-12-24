import type { Diagnostic } from './ast.ts'
import { generate } from './generator.ts'
import { parse } from './parser.ts'
import type { CompileResult, GeneratedOutput } from './types.ts'
import { toErrors, validate } from './validate.ts'

export type { CompileError, CompileResult } from './types.ts'

const empty: GeneratedOutput = { html: '', css: '', js: '' }
const failed = (issues: Diagnostic[]) => issues.some(d => d.severity === 'error')

/** Errors give empty output with every diagnostic; warnings alone still compile. */
export function compile(source: string): CompileResult {
  const program = parse(source)
  const diagnostics = validate(program)
  let output = empty
  if (!failed(diagnostics)) {
    // Some values can only fail while the first render evaluates them.
    const renderIssues: Diagnostic[] = []
    output = generate(program, renderIssues)
    diagnostics.push(...renderIssues)
    if (failed(renderIssues)) output = empty
  }
  return { ...output, diagnostics, errors: toErrors(diagnostics) }
}
