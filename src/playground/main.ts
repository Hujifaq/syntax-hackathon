import './style.css'
import { compile } from '../compiler/index.ts'
import { renderErrors, selectionOf } from './errors.ts'
import { counter } from './examples.ts'
import { toDocument } from './preview.ts'

const editor = document.querySelector<HTMLTextAreaElement>('#src')!
const preview = document.querySelector<HTMLIFrameElement>('#preview')!
const errorTitle = document.querySelector<HTMLElement>('#errors-title')!
const errorList = document.querySelector<HTMLUListElement>('#errors')!

function update(): void {
  const result = compile(editor.value)
  preview.srcdoc = toDocument(result)
  renderErrors(errorTitle, errorList, result.diagnostics ?? [], (d) => {
    const [start, end] = selectionOf(editor.value, d)
    editor.focus()
    editor.setSelectionRange(start, end)
  })
}

editor.value = counter
editor.addEventListener('input', update)
update()
