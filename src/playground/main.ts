import './style.css'
import { compile, type CompileResult } from '../compiler/index.ts'

const editor = document.querySelector<HTMLTextAreaElement>('#editor')!
const preview = document.querySelector<HTMLIFrameElement>('#preview')!
const errorList = document.querySelector<HTMLUListElement>('#errors')!

function toDocument({ html, css, js }: CompileResult): string {
  return `<!doctype html>
<html>
<head><meta charset="UTF-8"><style>${css}</style></head>
<body>${html}<script>${js}</script></body>
</html>`
}

function update(): void {
  const result = compile(editor.value)
  preview.srcdoc = toDocument(result)
  errorList.replaceChildren(
    ...result.errors.map(({ line, message }) => {
      const item = document.createElement('li')
      item.textContent = `Line ${line}: ${message}`
      return item
    }),
  )
}

editor.addEventListener('input', update)
update()
