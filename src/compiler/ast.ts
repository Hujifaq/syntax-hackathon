import type { Diagnostic as CompilerDiagnostic, SourceSpan } from './diagnostics.ts'
import { diag } from './diagnostics.ts'

export type Loc = SourceSpan
export type Diagnostic = CompilerDiagnostic & { loc: Loc }

// Keep the exact offsets for AST consumers, including zero-width tokens.
export function syntaxIssue(loc: Loc, message: string): Diagnostic {
  return { ...diag('SYN003', loc), message, loc }
}

export interface Property { name: string; value: string; loc: Loc; valueLoc?: Loc }
export interface PageNode { kind: 'page'; title: string; loc: Loc }
export type ValueNode = number | string | boolean | unknown[]
export interface StateNode { kind: 'state'; name: string; value: ValueNode; loc: Loc }
export interface StyleNode {
  kind: 'style'
  selector: string
  hover: boolean
  props: Property[]
  loc: Loc
}
export interface ShowNode {
  kind: 'show'
  element: string
  elementLoc: Loc
  text?: string
  textLoc?: Loc
  conditionLoc?: Loc
  boundTo?: string
  boundLoc?: Loc
  ifCond?: string
  listLoc?: Loc
  keyLoc?: Loc
  forEach?: { item: string; list: string; key?: string }
  withs: Property[]
  has: Property[]
  whens: { event: string; statements: string[]; statementLocs: Loc[]; loc: Loc }[]
  children: ShowNode[]
  loc: Loc
}
export interface ErrorNode { kind: 'error'; loc: Loc }
export interface Program {
  type: 'Program'
  source: string
  page?: PageNode
  states: StateNode[]
  styles: StyleNode[]
  body: ShowNode[]
  loc: Loc
  diagnostics: Diagnostic[]
}
