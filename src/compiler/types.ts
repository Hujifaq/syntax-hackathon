import type { Diagnostic, SourceSpan } from './diagnostics.ts'

export type { Diagnostic, SourceSpan }

/** A piece of source text with its location. For quoted text, `text` is the inside of the quotes. */
export interface Raw {
  text: string
  span: SourceSpan
  quoted?: boolean
}

// ---- AST (what the parser produces) ----

export interface ElementNode {
  kind: Raw
  text?: Raw
  boundTo?: Raw
  forEach?: { name: Raw; list: Raw }
  cond?: Raw
  withs: { name: Raw; value: Raw }[]
  attrs: { name: Raw; value: Raw }[]
  events: { event: Raw; body: Raw }[]
  children: ElementNode[]
}

export interface StyleNode {
  selector: Raw
  props: { name: Raw; value: Raw }[]
}

export interface Program {
  type: 'Program'
  title?: Raw
  state: { name: Raw; value: Raw }[]
  styles: StyleNode[]
  body: ElementNode[]
}

// ---- IR (what lowering produces and codegen prints) ----

export interface ElementIR {
  tag: string
  attrs: Record<string, string>
  style: Record<string, string>
  text?: string
  children: ElementIR[]
  /** `data-b` id: the element has a binding that updates it. */
  bind?: number
  /** `data-on` id: the element has event handlers. */
  on?: number
}

export interface BindingIR {
  id: number
  deps: string[]
  /** JS statements; `el` is the bound element. */
  lines: string[]
}

export interface HandlerIR {
  id: number
  /** DOM event name (`click`, `input`, ...). */
  event: string
  /** JS statements; `$event` and `el` are in scope. */
  lines: string[]
}

export interface CssRule {
  selector: string
  decls: [prop: string, value: string][]
}

export interface PageIR {
  title: string
  state: { name: string; js: string }[]
  css: CssRule[]
  body: ElementIR[]
  bindings: BindingIR[]
  handlers: HandlerIR[]
}

export interface GeneratedOutput {
  title: string
  html: string
  css: string
  js: string
}

export interface CompileResult extends GeneratedOutput {
  errors: Diagnostic[]
}
