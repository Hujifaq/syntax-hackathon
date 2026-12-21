import { describe, expect, it } from 'vitest'
import { compile } from '../src/compiler/index.ts'

/** The handler body JS that `when clicked, <command>` compiles to. */
function handler(command: string): { lines: string[]; errors: NonNullable<ReturnType<typeof compile>["diagnostics"]> } {
  const r = compile(`page "T"
state count is 0
state name is "a"
state on is no
state items is empty list

show a button "Go"
  when clicked, ${command}
`)
  const m = /\(\$event, el\) => \{\n([\s\S]*?)\n\}\);/.exec(r.js)
  return { lines: (m?.[1] ?? '').split('\n').map((l) => l.trim()), errors: r.diagnostics! }
}

describe('command phrases', () => {
  it.each([
    ['set count to 5', 's.count = 5;'],
    ['set name to "hi there"', 's.name = "hi there";'],
    ['add 1 to count', 's.count += 1;'],
    ['subtract 2 from count', 's.count -= 2;'],
    ['toggle on', 's.on = !s.on;'],
    ['append "x" to items', 's.items.push("x");'],
    ['remove "x" from items', '{ const _i = s.items.indexOf("x"); if (_i >= 0) s.items.splice(_i, 1); }'],
    ['add {count * 2} to count', 's.count += (s.count * 2);'],
    ['set on to yes', 's.on = true;'],
  ])('%s', (command, js) => {
    const { lines, errors } = handler(command)
    expect(errors).toEqual([])
    expect(lines).toEqual([js])
  })

  it('splits several commands at "then"', () => {
    expect(handler('add 1 to count then set name to "done" then toggle on').lines).toEqual([
      's.count += 1;',
      's.name = "done";',
      's.on = !s.on;',
    ])
  })

  it('does not split at "then" inside text or braces', () => {
    expect(handler('set name to "first then second"').lines).toEqual(['s.name = "first then second";'])
  })

  it('reads "value" as the typed text', () => {
    expect(handler('set name to value').lines).toEqual(['s.name = $event.target.value;'])
  })

  it('compiles the Todo command', () => {
    expect(handler('append {text: name, done: no} to items then set name to ""').lines).toEqual([
      's.items.push({text: s.name, done: false});',
      's.name = "";',
    ])
  })

  it('reports an unknown command with a suggestion', () => {
    const { errors } = handler('ad 1 to count')
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatchObject({ code: 'SYN003', hint: "did you mean 'add'?" })
  })

  it('reports an unknown state variable with a suggestion, at its position', () => {
    const { errors } = handler('add 1 to cout')
    expect(errors[0]).toMatchObject({ code: 'SYN201', hint: "did you mean 'count'?", line: 8, col: 26 })
  })
})
