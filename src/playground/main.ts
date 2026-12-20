import './style.css'
import { compile } from '../compiler/index.ts'
import { counter } from './examples.ts'
import { toDocument } from './preview.ts'

const editor = document.querySelector<HTMLTextAreaElement>('#src')!
const preview = document.querySelector<HTMLIFrameElement>('#preview')!
const errors = document.querySelector<HTMLPreElement>('#errors')!

function update(): void {
  const result = compile(editor.value)
  preview.srcdoc = toDocument(result)
  errors.textContent = result.errors
    .map(({ line, message }) => `Line ${line}: ${message}`)
    .join('\n')
}

editor.value = counter
editor.addEventListener('input', update)
update()
