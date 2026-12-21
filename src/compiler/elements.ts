export const elements = new Map(Object.entries({
  box: 'div', section: 'section', heading: 'h1', subheading: 'h2', text: 'p',
  form: 'form', button: 'button', input: 'input', link: 'a', image: 'img',
  list: 'ul', item: 'li', br: 'br', hr: 'hr',
}))

export const voidTags = new Set(['input', 'img', 'br', 'hr'])
