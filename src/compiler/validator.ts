import { diag, type Diagnostic } from './diagnostics.ts'
import { ELEMENTS, EVENTS } from './phrases.ts'
import { spanAt } from './source.ts'
import { closest } from './suggest.ts'
import type { ElementNode, Program } from './types.ts'

/** Structural errors: a missing page line, unknown elements and unknown events. */
export function validate(program: Program): Diagnostic[] {
  const out: Diagnostic[] = []
  if (!program.title) out.push(diag('SYN101', { line: 1, col: 1, start: 0, end: 1 }))

  const visit = (node: ElementNode) => {
    if (!(node.kind.text in ELEMENTS)) {
      out.push(diag('SYN103', node.kind.span, { name: node.kind.text, suggestion: closest(node.kind.text, Object.keys(ELEMENTS)) }))
    }
    for (const { event } of node.events) {
      if (!(event.text in EVENTS)) out.push(diag('SYN104', spanAt(event, 0, event.text.length), { name: event.text }))
    }
    node.children.forEach(visit)
  }
  program.body.forEach(visit)
  return out
}
