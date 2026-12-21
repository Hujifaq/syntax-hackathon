import type { Diagnostic } from '../compiler/diagnostics.ts'

/** Offset in `source` of a 1-based line and column. */
export function lineColToOffset(source: string, line: number, col: number): number {
  let offset = 0
  for (let i = 1; i < line; i++) {
    const next = source.indexOf('\n', offset)
    if (next < 0) return source.length
    offset = next + 1
  }
  return Math.min(offset + col - 1, source.length)
}

/** The selection a diagnostic marks: the offsets of its start and end. */
export function selectionOf(source: string, d: Diagnostic): [start: number, end: number] {
  const start = lineColToOffset(source, d.line, d.col)
  return [start, Math.max(lineColToOffset(source, d.endLine, d.endCol), start + 1)]
}

/**
 * Fills the Errors panel. Text goes in with `textContent` only, so source text can never become markup.
 * `onSelect` is called with the diagnostic whose row was clicked.
 */
export function renderErrors(
  title: HTMLElement,
  list: HTMLUListElement,
  diagnostics: Diagnostic[],
  onSelect: (d: Diagnostic) => void,
): void {
  const doc = list.ownerDocument
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text: string) => {
    const node = doc.createElement(tag)
    node.className = className
    node.textContent = text
    return node
  }

  title.textContent = `Errors (${diagnostics.length})`
  if (diagnostics.length === 0) {
    list.replaceChildren(el('li', 'ok', '✓ No errors'))
    return
  }
  list.replaceChildren(
    ...diagnostics.map((d) => {
      const row = doc.createElement('li')
      const button = doc.createElement('button')
      button.type = 'button'
      button.className = `problem ${d.severity}`
      button.append(
        el('span', 'icon', '●'),
        el('span', 'code', d.code),
        el('span', 'where', `${d.line}:${d.col}`),
        el('span', 'message', d.message + (d.hint ? `. ${d.hint[0]!.toUpperCase()}${d.hint.slice(1)}` : '')),
      )
      button.setAttribute('aria-label', `${d.severity} ${d.code} at line ${d.line}, column ${d.col}: ${d.message}`)
      button.addEventListener('click', () => onSelect(d))
      row.append(button)
      return row
    }),
  )
}
