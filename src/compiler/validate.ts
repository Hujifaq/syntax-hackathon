import { syntaxIssue, type Diagnostic, type Loc, type Program, type ShowNode } from './ast.ts'
import { diag } from './diagnostics.ts'
import { elements, events, tagFor } from './elements.ts'
import { parseExpr, type Expr } from './expr.ts'
import { parseStatement, StatementError } from './statements.ts'
import { closest } from './suggest.ts'
import { splitTemplate } from './template.ts'
import type { CompileError } from './types.ts'

/** Every problem in the program, the parser's included, in source order. It never stops at the first one. */
export function validate(program: Program): Diagnostic[] {
  const found = [...program.diagnostics]
  const states = program.states.map(s => s.name)

  // A `page` line that failed to parse already has its own diagnostic.
  if (!program.page && !/^page\b/m.test(program.source)) {
    const loc = { line: 1, col: 1, start: 0, end: 0 }
    found.push({ ...diag('SYN101', loc), loc })
  }

  function unreadable(error: unknown, loc: Loc) {
    found.push({ ...diag('SYN202', loc, { reason: (error as Error).message }), loc })
  }

  function expression(src: string, loc: Loc): Expr | undefined {
    try {
      return parseExpr(src, loc)
    } catch (error) {
      unreadable(error, loc)
    }
  }

  function names(expr: Expr | undefined, scope: ReadonlySet<string>) {
    if (!expr) return
    if (expr.op !== 'name') {
      expr.args.forEach(arg => names(arg, scope))
      return
    }
    const name = String(expr.value)
    if (scope.has(name) || states.includes(name)) return
    const suggestion = closest(name, [...states, ...scope])
    found.push({ ...diag('SYN201', expr.loc, { name, suggestion }), loc: expr.loc })
  }

  function template(value: string, loc: Loc, scope: ReadonlySet<string>) {
    for (const part of splitTemplate(value, loc, program.source)) {
      if (typeof part === 'string') continue
      if (!part.closed) unreadable(Error('Unclosed expression'), part.loc)
      else names(expression(part.src, part.loc), scope)
    }
  }

  function element(node: ShowNode, outer: ReadonlySet<string>, inList: boolean) {
    const scope = node.forEach ? new Set([...outer, node.forEach.item]) : outer

    if (!tagFor(node.element)) {
      const suggestion = closest(node.element, elements.keys())
      found.push({ ...diag('SYN103', node.elementLoc, { name: node.element, suggestion }), loc: node.elementLoc })
    }
    if (node.text !== undefined) template(node.text, node.textLoc ?? node.loc, scope)
    for (const property of node.has) template(property.value, property.valueLoc ?? property.loc, scope)

    // A two-way binding writes back, so it needs a state variable, not a loop variable.
    if (node.boundTo) names(expression(node.boundTo, node.boundLoc ?? node.loc), new Set())
    if (node.ifCond) names(expression(node.ifCond, node.conditionLoc ?? node.loc), scope)

    if (node.forEach) {
      const { list, key } = node.forEach
      // The list is read before the loop variable exists.
      names(expression(list, node.listLoc ?? node.loc), outer)
      if (key) names(expression(key, node.keyLoc ?? node.loc), scope)
      else found.push({ ...diag('SYN301', node.loc), loc: node.loc })
      if (inList) found.push(syntaxIssue(node.loc, 'A list inside a repeated item is not supported yet'))
    }

    const handlerScope = new Set([...scope, 'value'])
    for (const handler of node.whens) {
      if (!events.has(handler.event)) {
        found.push({ ...diag('SYN104', handler.loc, { name: handler.event }), loc: handler.loc })
      }
      // Commands are checked even when the event name is wrong, so all mistakes show at once.
      handler.statements.forEach((text, i) => {
        const at = handler.statementLocs[i] ?? handler.loc
        try {
          const statement = parseStatement(text, at)
          names(statement.target, handlerScope)
          names(statement.value, handlerScope)
        } catch (error) {
          if (!(error instanceof StatementError)) return unreadable(error, at)
          found.push({ ...diag('SYN003', error.loc, { suggestion: error.suggestion }), loc: error.loc })
        }
      })
    }

    node.children.forEach(child => element(child, scope, inList || node.forEach !== undefined))
  }

  program.body.forEach(node => element(node, new Set(), false))
  return found.sort((a, b) => a.loc.start - b.loc.start)
}

export function toErrors(issues: Diagnostic[]): CompileError[] {
  return issues.filter(d => d.severity === 'error')
    .map(({ message, line, col }) => ({ message, line, column: col }))
}
