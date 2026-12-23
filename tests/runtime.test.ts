import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compiler/index.ts'
import { toDocument } from '../src/playground/preview.ts'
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

describe('has and bound to', () => {
  it('writes the placeholder and ties the Todo input to the draft', async () => {
    const { document, window, click } = open(readFileSync('examples/todo.syn', 'utf8'))
    const input = document.querySelector('input')!
    expect(input.getAttribute('placeholder')).toBe('New task')
    input.value = 'tea'
    input.dispatchEvent(new window.Event('input', { bubbles: true }))
    click(document.querySelector('button')!)
    await tick()
    expect(document.querySelector('li')!.textContent).toBe('tea')
    expect(input.value).toBe('')
  })

  it('binds a checkbox through `checked`, in both directions', async () => {
    const { document, click } = open(`page "T"
state agreed is yes

show an input bound to agreed
  has type "checkbox"
show a button "Flip"
  when clicked, toggle agreed
show a text "{agreed}"
`)
    const box = document.querySelector('input')!
    expect(box.checked).toBe(true)
    click(document.querySelector('button')!)
    await tick()
    expect(box.checked).toBe(false)
    box.click()
    box.dispatchEvent(new box.ownerDocument.defaultView!.Event('input', { bubbles: true }))
    await tick()
    expect(document.querySelector('p')!.textContent).toBe('true')
  })

  it('updates the state before the input\'s own `when typed` commands run', async () => {
    const { document, window } = open(`page "T"
state name is ""
state copy is ""

show an input bound to name
  when typed, set copy to name
show a text "{copy}"
`)
    const input = document.querySelector('input')!
    input.value = 'ann'
    input.dispatchEvent(new window.Event('input', { bubbles: true }))
    await tick()
    expect(document.querySelector('p')!.textContent).toBe('ann')
  })
})

describe('lists, conditions and commands', () => {
  it('shows an element whose condition starts false once it becomes true', async () => {
    const { document, click } = open(`page "T"
state n is 0

show a button "Go"
  when clicked, add 1 to n
show a text "Many" if n is more than 1
`)
    const many = document.querySelector('p')!
    expect(many.hidden).toBe(true)
    click(document.querySelector('button')!)
    click(document.querySelector('button')!)
    await tick()
    expect(many.hidden).toBe(false)
  })

  it('builds list items with child elements and handlers that know their item', async () => {
    const { document, click } = open(`page "T"
state names is empty list

show a button "Add"
  when clicked, append {label: "x", n: 0} to names
show a list
  show an item for each person in names
    show a text "{person.label}:{person.n}"
    show a button "Up"
      when clicked, add 1 to person.n
`)
    click(document.querySelector('button')!)
    click(document.querySelector('button')!)
    await tick()
    expect([...document.querySelectorAll('li p')].map((p) => p.textContent)).toEqual(['x:0', 'x:0'])
    // The second item's Up button changes only the second item.
    click(document.querySelectorAll('li button')[1]!)
    await tick()
    expect([...document.querySelectorAll('li p')].map((p) => p.textContent)).toEqual(['x:0', 'x:1'])
  })

  it('removes the item, and removing something that is not there removes nothing', async () => {
    const { document, click } = open(`page "T"
state items is empty list

show a button "Add"
  when clicked, append "a" to items then append "b" to items
show a button "Drop b"
  when clicked, remove "b" from items
show a button "Drop z"
  when clicked, remove "z" from items
show a text "{items.length}"
`)
    const [add, dropB, dropZ] = [...document.querySelectorAll('button')]
    click(add!)
    await tick()
    click(dropZ!)
    await tick()
    expect(document.querySelector('p')!.textContent).toBe('2')
    click(dropB!)
    await tick()
    expect(document.querySelector('p')!.textContent).toBe('1')
  })

  it('does not run script text from state into the page', async () => {
    const { document, window } = open(`page "T"
state html is "<img src=x onerror=alert(1)>"

show a text "{html}"
`)
    expect(document.querySelector('img')).toBeNull()
    expect(document.querySelector('p')!.textContent).toBe('<img src=x onerror=alert(1)>')
    expect(window).toBeTruthy()
  })
})
