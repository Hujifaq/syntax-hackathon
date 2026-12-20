import type { CompileError, Program } from './types.ts'
import { elements } from './elements.ts'

export function validate(program: Program): CompileError[] {
  const diagnostics = [...program.diagnostics]
  function visit(nodes: Program['body']) {
    for (const node of nodes) {
      if (!elements.has(node.element)) {
        diagnostics.push({ loc: node.elementLoc, message: 'Unknown element: ' + node.element })
      }
      visit(node.children)
    }
  }
  visit(program.body)
  return diagnostics.sort((a, b) => a.loc.start - b.loc.start)
    .map(({ message, loc }) => ({ message, line: loc.line, column: loc.col }))
}
