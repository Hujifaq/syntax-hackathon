import { syntaxIssue } from './ast.ts'
import type { Program } from './ast.ts'
import { parseLine, type Block } from './phrases.ts'
import { tokenize, type Token } from './tokenizer.ts'

export function parse(source: string): Program {
  const { tokens, diagnostics } = tokenize(source)
  const program: Program = {
    type: 'Program', source, states: [], styles: [], body: [], diagnostics,
    loc: { line: 1, col: 1, start: 0, end: source.length },
  }
  // Incomplete tokens already have an exact diagnostic. Do not parse a truncated statement.
  const brokenLines = new Set(diagnostics.filter(d => d.code === 'SYN002' || d.code === 'SYN202').map(d => d.line))
  const parents: Block[] = [program]
  let previous: Block | undefined
  let line: Token[] = []
  for (const token of tokens) {
    switch (token.kind) {
      case 'indent':
        if (!previous || ('kind' in previous && previous.kind === 'error')) {
          diagnostics.push(syntaxIssue(token.loc, 'Unexpected indentation'))
          parents.push({ kind: 'error', loc: token.loc })
        } else parents.push(previous)
        break
      case 'dedent':
        parents.pop()
        break
      case 'newline':
        previous = line.length && !brokenLines.has(token.loc.line) ? parseLine(program, parents.at(-1)!, line, source) : undefined
        line = []
        break
      default:
        line.push(token)
    }
  }
  return program
}
