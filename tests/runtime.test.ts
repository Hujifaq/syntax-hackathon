import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import { compile, toDocument } from '../src/compiler/index.ts'
import { RUNTIME } from '../src/compiler/runtime.ts'

const tick = () => Promise.resolve()

function open(source: string) {
  const result = compile(source)
  expect(result.errors).toEqual([])
  const dom = new JSDOM(toDocument(result), { runScripts: 'dangerously' })
  const { document } = dom.window
  return { document, window: dom.window, click: (el: Element) => el.dispatchEvent(new dom.window.Event('click', { bubbles: true })) }
}

describe('Counter', () => {
  const source = readFileSync('examples/counter.syn', 'utf8')

  it('shows the initial value', () => {
    expect(open(source).document.querySelector('h1')!.textContent).toBe('Count: 0')
  })

  it('updates the heading after clicking Add', async () => {
    const { document, click } = open(source)
    click(document.querySelector('button')!)
    await tick()
    expect(document.querySelector('h1')!.textContent).toBe('Count: 1')
    click(document.querySelector('button')!)
    click(document.querySelector('button')!)
    await tick()
    expect(document.querySelector('h1')!.textContent).toBe('Count: 3')
  })
})

describe('Todo', () => {
  const source = readFileSync('examples/todo.syn', 'utf8')

  it('adds, completes and counts items', async () => {
    const { document, window, click } = open(source)
    const input = document.querySelector('input')!
    const add = document.querySelector('button')!
    expect(document.querySelector('p')!.hidden).toBe(false)

    input.value = 'buy milk'
    input.dispatchEvent(new window.Event('input', { bubbles: true }))
    click(add)
    await tick()

    expect(document.querySelectorAll('li')).toHaveLength(1)
    expect(document.querySelector('li')!.textContent).toBe('buy milk')
    expect(document.querySelector('h1')!.textContent).toBe('Todos (1)')
    expect(input.value).toBe('')
    expect(document.querySelector('p')!.hidden).toBe(true)

    click(document.querySelector('li')!)
    await tick()
    expect(document.querySelector('li')!.className).toBe('done')
  })
})

describe('createState', () => {
  const { createState } = new Function(`${RUNTIME}\nreturn { createState }`)() as {
    createState: (initial: object, flush: (keys: string[]) => void) => Record<string, any>
  }

  it('flushes once for many changes in the same tick, listing each changed key once', async () => {
    const calls: string[][] = []
    const s = createState({ a: 0, b: 0, list: [] as number[] }, (keys) => calls.push(keys))
    s.a = 1
    s.a = 2
    s.b = 3
    s.list.push(1)
    expect(calls).toEqual([])
    await tick()
    expect(calls).toEqual([['a', 'b', 'list']])
    s.a = 3
    await tick()
    expect(calls).toHaveLength(2)
  })

  it('reports the top-level key when a nested value changes', async () => {
    const calls: string[][] = []
    const s = createState({ todos: [{ done: false }] }, (keys) => calls.push(keys))
    s.todos[0].done = true
    await tick()
    expect(calls).toEqual([['todos']])
  })

  it('finds objects with indexOf, so `remove` works on lists of records', () => {
    const s = createState({ list: [{ n: 1 }, { n: 2 }] }, () => {})
    expect(s.list.indexOf(s.list[1])).toBe(1)
  })
})
