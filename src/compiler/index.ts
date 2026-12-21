import { generate } from './generator.ts'
import { parse } from './parser.ts'
import type { CompileResult } from './types.ts'
import { collectDiagnostics, toErrors } from './validator.ts'

export type { CompileError, CompileResult } from './types.ts'

export function compile(source: string): CompileResult {
  const program = parse(source)
  const output = generate(program)
  const diagnostics = collectDiagnostics(program)
  return { ...output, diagnostics, errors: toErrors(diagnostics) }
}
