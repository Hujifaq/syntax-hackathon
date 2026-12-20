import type { Loc, ValueNode } from './ast.ts'
import type { Expr } from './expr.ts'

export type TextPart = string | { expr: Expr; loc: Loc }
export interface ElementIR {
  tag: string
  attrs: Record<string, TextPart[]>
  classParts?: TextPart[]
  style: Record<string, string>
  events: { event: string; statements: string[]; loc: Loc }[]
  bind?: string
  if?: { cond: Expr; deps: string[] }
  each?: { item: string; list: Expr; key?: Expr; deps: string[] }
  children: ElementIR[]
  textParts: TextPart[]
  deps: string[]
  loc: Loc
}
export interface PageIR {
  title: string
  state: Record<string, ValueNode>
  css: { selector: string; style: Record<string, string> }[]
  body: ElementIR[]
}
