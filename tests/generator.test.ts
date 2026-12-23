import { expect, it } from 'vitest'
import { compile } from '../src/compiler/index.ts'
import { counter, profile } from '../src/playground/examples.ts'
import { toDocument } from '../src/playground/preview.ts'

it('renders the initial Counter in a single preview document', () => {
  const result = compile(counter)
  expect(result.errors).toEqual([])
  expect(result.html).toContain('<title>Counter</title>')
  expect(result.html).toContain('<div style="padding:24px"><h1 data-b="0">Count: 0</h1><button data-on="0">Add</button></div>')
  // The page's CSS and script are added to the one document.
  expect(toDocument(result)).toContain('<script>')
  expect(toDocument(result)).toContain('createState')
  expect(compile(counter.replace('is 0', 'is 42')).html).toContain('Count: 42')
})

it('escapes text and attributes and suppresses executable attributes', () => {
  const { html } = compile('page "T"\nshow a link "<&>"\n  has title "a&b"\n  has onclick "alert(1)"\n  has href "javascript:alert(2)"')
  expect(html).toContain('<a title="a&amp;b">&lt;&amp;&gt;</a>')
  expect(compile(profile).html).toContain('alt="avatar"><h1>Anda</h1>')
})

it('returns source locations for bad statements and unknown elements', () => {
  const result = compile('page "T"\noops\nshow a widget')
  expect(result.errors.map(e => [e.line, e.column])).toEqual([[2, 1], [3, 8]])
})
