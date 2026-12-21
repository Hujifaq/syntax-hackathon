import type { Loc, ValueNode } from './ast.ts'
import type { Expr } from './expr.ts'

/** One command after `when EVENT,`: `add 1 to count` is { op: 'add', value: 1, target: count }. */
export interface StatementIR {
  op: 'set' | 'add' | 'subtract' | 'toggle' | 'append' | 'remove'
  target: Expr
  value?: Expr
  loc: Loc
}
export type TextPart = string | { expr: Expr; loc: Loc }
export interface ElementIR {
  tag: string
  attrs: Record<string, TextPart[]>
  classParts?: TextPart[]
  style: Record<string, string>
  events: { event: string; statements: string[]; ops: StatementIR[]; loc: Loc }[]
  bind?: string
  if?: { cond: Expr; deps: string[] }
  each?: { item: string; list: Expr; key?: Expr; deps: string[] }
  children: ElementIR[]
  textParts: TextPart[]
  deps: string[]
  /** `data-b` id: the element has a binding that updates it. */
  bindId?: number
  /** `data-on` id: the element has event handlers. */
  onId?: number
  loc: Loc
}
export interface PageIR {
  title: string
  state: Record<string, ValueNode>
  css: { selector: string; style: Record<string, string> }[]
  body: ElementIR[]
}
