/** Root of the syntax tree. Node types will be added with the real parser. */
export interface Program {
  type: 'Program'
  body: never[]
}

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
  errors: CompileError[]
}
