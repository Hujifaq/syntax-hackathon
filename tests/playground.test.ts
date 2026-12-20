import { expect, it, vi } from 'vitest'
import { counter } from '../src/playground/examples.ts'

it('loads Counter and refreshes the preview and diagnostics on input', async () => {
  const editor = Object.assign(new EventTarget(), { value: '' })
  const preview = { srcdoc: '' }
  const errors = { textContent: '' }
  const elements = new Map<string, object>([
    ['#src', editor], ['#preview', preview], ['#errors', errors],
  ])
  vi.stubGlobal('document', { querySelector: (id: string) => elements.get(id) })
  try {
    await import('../src/playground/main.ts')
    expect(editor.value).toBe(counter)
    expect(preview.srcdoc).toContain('<h1>Count: 0</h1>')

    editor.value = 'show a button "Test"\n  when flying, toggle done'
    editor.dispatchEvent(new Event('input'))
    expect(errors.textContent).toContain('error SYN104')
    expect(errors.textContent).toContain('playground.syn:2:3')
    expect(errors.textContent).toContain('hint: use clicked')

    editor.value = 'show a text "Fixed"'
    editor.dispatchEvent(new Event('input'))
    expect(errors.textContent).toBe('')
    expect(preview.srcdoc).toContain('<p>Fixed</p>')
  } finally {
    vi.unstubAllGlobals()
  }
})
