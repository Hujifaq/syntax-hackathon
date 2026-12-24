export const elements = new Map(Object.entries({
  box: 'div', section: 'section', heading: 'h1', subheading: 'h2', text: 'p',
  form: 'form', button: 'button', input: 'input', link: 'a', image: 'img',
  list: 'ul', item: 'li', br: 'br', hr: 'hr',
}))

/** Real HTML tags that may be written directly. Tags that run code or load documents are left out. */
const htmlTags = new Set(('a abbr address area article aside audio b bdi bdo blockquote br button canvas caption cite code col '
  + 'colgroup data datalist dd del details dfn dialog div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 '
  + 'header hgroup hr i img input ins kbd label legend li main map mark menu meter nav ol optgroup option output p picture '
  + 'pre progress q rp rt ruby s samp search section select small source span strong sub summary sup table tbody td '
  + 'textarea tfoot th thead time tr track u ul var video wbr').split(' '))

/** The HTML tag for a .syn element word, or `undefined` for an unknown word. */
export const tagFor = (word: string) => elements.get(word) ?? (htmlTags.has(word) ? word : undefined)

export const voidTags = new Set(['input', 'img', 'br', 'hr', 'area', 'col', 'source', 'track', 'wbr'])

/** `when` event words -> DOM event names. */
export const events = new Map(Object.entries({
  clicked: 'click', changed: 'change', input: 'input', typed: 'input', submitted: 'submit',
  click: 'click', change: 'change', submit: 'submit',
}))
