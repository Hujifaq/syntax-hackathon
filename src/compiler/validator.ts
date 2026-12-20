import { diag, type Diagnostic } from './diagnostics.ts'
import type { CompileError, Program } from './types.ts'
import { elements } from './elements.ts'

export function collectDiagnostics(program: Program): Diagnostic[] {
  const diagnostics = [...program.diagnostics]
  function visit(nodes: Program['body']) {
    for (const node of nodes) {
      if (!elements.has(node.element)) {
        const issue = diag('SYN103', node.elementLoc, { name: node.element })
        diagnostics.push({ ...issue, loc: node.elementLoc })
      }
      visit(node.children)
    }
  }
  visit(program.body)
  return diagnostics.sort((a, b) => a.loc.start - b.loc.start)
}

export function toErrors(issues: Diagnostic[]): CompileError[] {
  return issues.filter(d => d.severity === 'error')
    .map(({ message, line, col }) => ({ message, line, column: col }))
}

export function validate(program: Program): CompileError[] {
  return toErrors(collectDiagnostics(program))
}
