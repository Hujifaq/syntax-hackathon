import { generate } from './generator.ts'
import { lower } from './lower.ts'
import { parse } from './parser.ts'
import type { CompileResult, GeneratedOutput } from './types.ts'
import { validate } from './validator.ts'

export type { Diagnostic } from './diagnostics.ts'
export type { CompileResult } from './types.ts'

/** Compiles .syn source. Output is produced even when there are errors, so the preview can keep up. */
export function compile(source: string): CompileResult {
  const { program, diagnostics: syntax } = parse(source)
  const { ir, diagnostics: semantic } = lower(program)
  const errors = [...syntax, ...validate(program), ...semantic].sort((a, b) => a.line - b.line || a.col - b.col)
  return { ...generate(ir), errors }
}

/** A complete page for an iframe or a test: styles in the head, the script at the end of the body. */
export function toDocument({ title, html, css, js }: GeneratedOutput): string {
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escape(title)}</title>
${css ? `<style>\n${css}\n</style>` : ''}
</head>
<body>
${html}
${js ? `<script>\n${js}\n</script>` : ''}
</body>
</html>`
}
