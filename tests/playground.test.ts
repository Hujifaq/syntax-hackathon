import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { expect, it, vi } from 'vitest'
import { counter } from '../src/playground/examples.ts'

it('loads Counter and refreshes the preview and Errors panel on input', async () => {
  const dom = new JSDOM(readFileSync('index.html', 'utf8'))
  const { document } = dom.window
  vi.stubGlobal('document', document)
  try {
    await import('../src/playground/main.ts')
    const editor = document.querySelector<HTMLTextAreaElement>('#src')!
    const preview = document.querySelector<HTMLIFrameElement>('#preview')!
    const title = document.querySelector('#errors-title')!
    const rows = () => [...document.querySelectorAll('#errors li')]
    const type = (value: string) => {
      editor.value = value
      editor.dispatchEvent(new dom.window.Event('input'))
    }

    expect(editor.value).toBe(counter)
    expect(preview.srcdoc).toContain('<h1 data-b="0">Count: 0</h1>')
    expect(title.textContent).toBe('Errors (0)')
    expect(document.querySelector('#errors .ok')!.textContent).toBe('✓ No errors')

    type('page "T"\nstate done is no\nshow a button "Test"\n  when flying, toggle done')
    expect(title.textContent).toBe('Errors (1)')
    expect(rows()).toHaveLength(1)
    expect(rows()[0]!.textContent).toContain('SYN104')
    expect(rows()[0]!.textContent).toContain('4:3')
    expect(rows()[0]!.textContent).toContain('Use clicked')

    // Clicking the row selects the problem line.
    rows()[0]!.querySelector('button')!.click()
    expect(editor.value.slice(editor.selectionStart, editor.selectionEnd)).toBe('when flying, toggle done')

    // Two typos: two rows, and each click lands exactly on the wrong word.
    type(counter.replace('{count}', '{cout}').replace('add 1 to count', 'add 1 to cuont'))
    expect(title.textContent).toBe('Errors (2)')
    expect(rows()).toHaveLength(2)
    const picked = rows().map((row) => {
      row.querySelector('button')!.click()
      return editor.value.slice(editor.selectionStart, editor.selectionEnd)
    })
    expect(picked).toEqual(['cout', 'cuont'])

    type('page "T"\nshow a text "Fixed"')
    expect(title.textContent).toBe('Errors (0)')
    expect(preview.srcdoc).toContain('<p>Fixed</p>')
  } finally {
    vi.unstubAllGlobals()
  }
})
