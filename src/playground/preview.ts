import type { CompileResult } from '../compiler/index.ts'

export function toDocument({ html, css, js }: CompileResult): string {
  return `<!doctype html>
<html>
<head><meta charset="UTF-8"><style>${css}</style></head>
<body>${html}<script>${js}</script></body>
</html>`
}
