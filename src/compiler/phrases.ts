/** Element words and the HTML tag each one becomes. */
export const ELEMENTS: Record<string, string> = {
  box: 'div',
  heading: 'h1',
  subheading: 'h2',
  text: 'p',
  button: 'button',
  input: 'input',
  image: 'img',
  link: 'a',
  list: 'ul',
  item: 'li',
}

export const VOID_TAGS = new Set(['input', 'img'])

/** Event words after `when`, and the DOM event each one listens to. */
export const EVENTS: Record<string, string> = {
  clicked: 'click',
  changed: 'change',
  typed: 'input',
  submitted: 'submit',
}

export const TOP_LEVEL_WORDS = ['page', 'state', 'style', 'show']
export const ELEMENT_LEVEL_WORDS = ['with', 'has', 'when', 'show']

/**
 * Command phrases allowed after `when EVENT,`. One word, one job:
 * `add` is for numbers, `append` is for lists. `join` is the word between the two parts,
 * `valueFirst` says whether the value comes before the target (`add 1 to count`).
 */
export type Statement = {
  join?: 'to' | 'from'
  valueFirst?: boolean
  js: (target: string, value: string) => string
}

export const STATEMENTS: Record<string, Statement> = {
  set: { join: 'to', js: (x, v) => `${x} = ${v};` },
  add: { join: 'to', valueFirst: true, js: (x, n) => `${x} += ${n};` },
  subtract: { join: 'from', valueFirst: true, js: (x, n) => `${x} -= ${n};` },
  toggle: { js: (x) => `${x} = !${x};` },
  append: { join: 'to', valueFirst: true, js: (list, v) => `${list}.push(${v});` },
  remove: { join: 'from', valueFirst: true, js: (list, v) => `${list}.splice(${list}.indexOf(${v}), 1);` },
}
