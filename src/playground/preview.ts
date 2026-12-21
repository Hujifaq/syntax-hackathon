import type { CompileResult } from '../compiler/index.ts'

export function toDocument({ html, css, js }: CompileResult): string {
  if (html.startsWith('<!DOCTYPE html>')) {
    if (css) html = html.replace('</head>', () => `<style>${css}</style></head>`)
    if (js) html = html.replace('</body>', () => `<script>${js}</script></body>`)
    return html
  }
  return `<!doctype html>
<html>
<head><meta charset="UTF-8"><style>${css}</style></head>
<body>${html}<script>${js}</script></body>
</html>`
}
