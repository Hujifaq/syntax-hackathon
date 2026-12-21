import type { Diagnostic } from './diagnostics.ts'
export type { Program } from './ast.ts'

export interface CompileError {
  message: string
  /** 1-based line number in the source. */
  line: number
  /** 1-based column number, when known. */
  column?: number
}

export interface GeneratedOutput {
  html: string
  css: string
  js: string
}

export interface CompileResult extends GeneratedOutput {
  diagnostics?: Diagnostic[]
  errors: CompileError[]
}
