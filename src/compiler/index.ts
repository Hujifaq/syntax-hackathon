import { generate } from './generator.ts'
import { parse } from './parser.ts'
import type { CompileResult } from './types.ts'
import { validate } from './validator.ts'

export type { CompileError, CompileResult } from './types.ts'

export function compile(source: string): CompileResult {
  const program = parse(source)
  const output = generate(program)
  return { ...output, errors: validate(program) }
}
