/**
 * Every compiler error and warning: the type, the codes and the printer.
 * Create diagnostics with `diag()` so that message text lives only here.
 */
export type Diagnostic = {
  code: DiagnosticCode
  severity: 'error' | 'warning'
  message: string
  hint?: string
  /** `line` and `col` are 1-based. `endCol` is the column just after the last marked character. */
  line: number
  col: number
  endLine: number
  endCol: number
}

/** Where a problem is. `start` and `end` are offsets into the source, so a token's location fits. */
export type SourceSpan = { line: number; col: number; start: number; end: number }

type Suggestion = { suggestion?: string }

type CodeArgs = {
  SYN001: { problem: 'odd'; spaces: number } | { problem: 'tab' } | { problem: 'too-deep' }
  SYN002: {}
  SYN003: Suggestion
  SYN101: { duplicate?: boolean }
  SYN102: { phrase: string }
  SYN103: { name: string } & Suggestion
  SYN104: { name: string }
  SYN201: { name: string } & Suggestion
  SYN202: { reason: string }
  SYN301: {}
}

export type DiagnosticCode = keyof CodeArgs

type CodeEntry<A> = {
  severity: Diagnostic['severity']
  message: (args: A) => string
  hint?: (args: A) => string | undefined
}

const didYouMean = ({ suggestion }: Suggestion) =>
  suggestion === undefined ? undefined : `did you mean '${suggestion}'?`

export const CODES: { [C in DiagnosticCode]: CodeEntry<CodeArgs[C]> } = {
  SYN001: {
    severity: 'error',
    message: (args) => {
      if (args.problem === 'tab') return 'Tabs are not allowed; use 2 spaces'
      if (args.problem === 'too-deep') return 'Line is indented more than one level deeper than the line above'
      return `Line is indented ${args.spaces} ${args.spaces === 1 ? 'space' : 'spaces'}; use multiples of 2`
    },
  },
  SYN002: { severity: 'error', message: () => 'Unterminated text: missing closing quote' },
  SYN003: { severity: 'error', message: () => "I don't understand this line", hint: didYouMean },
  SYN101: {
    severity: 'error',
    message: ({ duplicate }) => duplicate ? 'Only one page line is allowed' : 'Missing required line: page "Title"',
  },
  SYN102: {
    severity: 'error',
    message: ({ phrase }) => `'${phrase}' belongs inside an element, not at the top level`,
  },
  SYN103: { severity: 'error', message: ({ name }) => `Unknown element '${name}'`, hint: didYouMean },
  SYN104: {
    severity: 'error',
    message: ({ name }) => `Unknown event '${name}'`,
    hint: () => 'use clicked, changed, typed or submitted',
  },
  SYN201: { severity: 'error', message: ({ name }) => `Unknown state variable '${name}'`, hint: didYouMean },
  SYN202: { severity: 'error', message: ({ reason }) => `Cannot read this expression: ${reason}` },
  SYN301: {
    severity: 'warning',
    message: () => "'for each' without 'keyed by'; list updates will re-render everything",
  },
}

/** Builds a diagnostic. The arguments may be left out for codes that need none. */
export function diag<C extends DiagnosticCode>(
  code: C,
  span: SourceSpan,
  ...[args]: {} extends CodeArgs[C] ? [args?: CodeArgs[C]] : [args: CodeArgs[C]]
): Diagnostic {
  const entry: CodeEntry<CodeArgs[C]> = CODES[code]
  const values = (args ?? {}) as CodeArgs[C]
  const hint = entry.hint?.(values)
  return {
    code,
    severity: entry.severity,
    message: entry.message(values),
    ...(hint === undefined ? {} : { hint }),
    line: span.line,
    col: span.col,
    endLine: span.line,
    endCol: span.col + Math.max(span.end - span.start, 1),
  }
}

/** Prints a diagnostic with its source line and a `^` under the marked text. */
export function formatDiagnostic(d: Diagnostic, source: string, filename: string): string {
  const text = source.split(/\r?\n/)[d.line - 1] ?? ''
  const gutter = ' '.repeat(String(d.line).length + 2)
  // Tabs are kept in the padding so the carets stay under the right characters.
  const padding = text.slice(0, d.col - 1).replace(/[^\t]/g, ' ')
  // A span that runs past this line is marked to the end of it.
  const endCol = d.endLine > d.line ? text.length + 1 : Math.min(d.endCol, text.length + 1)
  const carets = '^'.repeat(Math.max(endCol - d.col, 1))

  const lines = [
    `${d.severity} ${d.code}: ${d.message}`,
    `${gutter.slice(1)}--> ${filename}:${d.line}:${d.col}`,
    `${gutter}|`,
    ` ${d.line} | ${text}`,
    `${gutter}| ${padding}${carets}`,
  ]
  if (d.hint !== undefined) lines.push(`${gutter}= hint: ${d.hint}`)
  return lines.join('\n')
}
