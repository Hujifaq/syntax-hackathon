import { expect, it, vi } from 'vitest'
import { compile } from '../src/compiler/index.ts'
import { counter } from '../src/playground/examples.ts'

vi.mock('../src/compiler/index.ts', () => ({ compile: vi.fn() }))

it('loads Counter and refreshes the preview and diagnostics on input', async () => {
  const editor = Object.assign(new EventTarget(), { value: '' })
  const preview = { srcdoc: '' }
  const errors = { textContent: '' }
  const elements = new Map<string, object>([
    ['#src', editor], ['#preview', preview], ['#errors', errors],
  ])
  vi.stubGlobal('document', { querySelector: (id: string) => elements.get(id) })
  const empty = { html: '', css: '', js: '', errors: [] }
  vi.mocked(compile)
    .mockReturnValueOnce({ ...empty, html: '<h1>Count: 0</h1>' })
    .mockReturnValueOnce({ ...empty, errors: [{ line: 2, message: 'Invalid' }] })
    .mockReturnValueOnce({ ...empty, html: '<p>Fixed</p>' })

  try {
    await import('../src/playground/main.ts')
    expect(editor.value).toBe(counter)
    expect(compile).toHaveBeenCalledWith(counter)
    expect(preview.srcdoc).toContain('<h1>Count: 0</h1>')

    editor.value = 'page "Test"\n?'
    editor.dispatchEvent(new Event('input'))
    expect(compile).toHaveBeenLastCalledWith(editor.value)
    expect(errors.textContent).toBe('Line 2: Invalid')

    editor.value = 'show a paragraph "Fixed"'
    editor.dispatchEvent(new Event('input'))
    expect(errors.textContent).toBe('')
    expect(preview.srcdoc).toContain('<p>Fixed</p>')
  } finally {
    vi.unstubAllGlobals()
  }
})
