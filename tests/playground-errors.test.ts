import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compiler/index.ts'
import { lineColToOffset, renderErrors, selectionOf } from '../src/playground/errors.ts'

const source = `page "Counter"
state count is 0

show a heading "Count: {cout}"
  when clicked, add 1 to cuont`

function panel() {
  const { document } = new JSDOM('<h2 id="t"></h2><ul id="l"></ul>').window
  return { title: document.querySelector<HTMLElement>('#t')!, list: document.querySelector<HTMLUListElement>('#l')!, document }
}

describe('lineColToOffset', () => {
  it('counts lines and columns from 1', () => {
    expect(lineColToOffset('ab\ncd', 1, 1)).toBe(0)
    expect(lineColToOffset('ab\ncd', 2, 2)).toBe(4)
    expect(lineColToOffset('ab', 9, 1)).toBe(2)
  })
})

describe('renderErrors', () => {
  it('shows the count and one row per error', () => {
    const { title, list } = panel()
    const errors = compile(source).diagnostics!
    renderErrors(title, list, errors, () => {})
    expect(errors).toHaveLength(2)
    expect(title.textContent).toBe('Errors (2)')
    expect(list.querySelectorAll('li')).toHaveLength(2)
    expect(list.querySelector('li')!.textContent).toBe("●SYN2014:25Unknown state variable 'cout'. Did you mean 'count'?")
  })

  it('selects exactly the wrong word when a row is clicked', () => {
    const { title, list, document } = panel()
    let picked = ''
    renderErrors(title, list, compile(source).diagnostics!, (d) => {
      const [start, end] = selectionOf(source, d)
      picked = source.slice(start, end)
    })
    ;(list.querySelectorAll('button')[1] as HTMLButtonElement).click()
    expect(picked).toBe('cuont')
    list.querySelector('button')!.click()
    expect(picked).toBe('cout')
    expect(document).toBeTruthy()
  })

  it('shows a green "No errors" when there is nothing to report', () => {
    const { title, list } = panel()
    renderErrors(title, list, [], () => {})
    expect(title.textContent).toBe('Errors (0)')
    expect(list.textContent).toBe('✓ No errors')
    expect(list.querySelector('.ok')).not.toBeNull()
  })

  it('never turns source text into markup', () => {
    const { title, list } = panel()
    renderErrors(title, list, compile("page \"T\"\nshow a <img src=x onerror=alert(1)> \"x\"").diagnostics!, () => {})
    expect(list.querySelector('img')).toBeNull()
  })
})
