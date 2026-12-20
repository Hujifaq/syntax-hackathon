export interface Loc {
  line: number
  col: number
  start: number
  end: number
}

export interface Diagnostic {
  message: string
  loc: Loc
}
