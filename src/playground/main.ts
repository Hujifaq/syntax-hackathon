import './style.css'
import { compile, toDocument } from '../compiler/index.ts'
import { renderErrors, selectionOf } from './errors.ts'

const editor = document.querySelector<HTMLTextAreaElement>('#editor')!
const preview = document.querySelector<HTMLIFrameElement>('#preview')!
const errorTitle = document.querySelector<HTMLElement>('#errors-title')!
const errorList = document.querySelector<HTMLUListElement>('#errors')!

function update(): void {
  const result = compile(editor.value)
  preview.srcdoc = toDocument(result)
  renderErrors(errorTitle, errorList, result.errors, (d) => {
    const [start, end] = selectionOf(editor.value, d)
    editor.focus()
    editor.setSelectionRange(start, end)
  })
}

editor.addEventListener('input', update)
update()
