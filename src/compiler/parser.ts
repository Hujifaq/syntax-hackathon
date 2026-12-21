import { diag, type Diagnostic } from './diagnostics.ts'
import { lex, type Line } from './lexer.ts'
import { ELEMENT_LEVEL_WORDS, TOP_LEVEL_WORDS } from './phrases.ts'
import { slice, spanAt, splitWord, sub, unquote } from './source.ts'
import { closest } from './suggest.ts'
import type { ElementNode, Program, Raw } from './types.ts'

function lineRaw(line: Line): Raw {
  return { text: line.text, span: { line: line.no, col: line.indent + 1, start: line.offset, end: line.offset + line.text.length } }
}

/** Calls `fn` for each line at the top of `lines`, with the deeper lines that belong to it. */
function eachLine(lines: Line[], fn: (line: Line, block: Line[]) => void): void {
  for (let i = 0; i < lines.length; ) {
    const line = lines[i]!
    let j = i + 1
    while (j < lines.length && lines[j]!.level > line.level) j++
    fn(line, lines.slice(i + 1, j))
    i = j
  }
}

/** .syn text -> AST, plus syntax errors. Always returns a program, however broken the source. */
export function parse(source: string): { program: Program; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = []
  const program: Program = { type: 'Program', state: [], styles: [], body: [] }

  const unknownLine = (line: Line, words: string[]) => {
    const r = lineRaw(line)
    const word = /^\S+/.exec(line.text)![0]
    const suggestion = closest(word, words)
    diagnostics.push(diag('SYN003', suggestion ? spanAt(r, 0, word.length) : r.span, { suggestion }))
  }

  eachLine(lex(source, diagnostics), (line, block) => {
    const r = lineRaw(line)
    const word = /^\S+/.exec(line.text)![0]

    if (word === 'page') {
      const m = /^page\s+"([^"]*)"\s*$/.exec(line.text)
      if (m) program.title = slice(r, line.text.indexOf('"') + 1, line.text.lastIndexOf('"'))
      else unknownLine(line, [])
    } else if (word === 'state') {
      const m = /^state\s+([A-Za-z_]\w*)\s+is\s+(.+)$/.exec(line.text)
      if (m) program.state.push({ name: sub(r, line.text.indexOf(m[1]!), line.text.indexOf(m[1]!) + m[1]!.length), value: sub(r, line.text.length - m[2]!.length) })
      else unknownLine(line, [])
    } else if (word === 'style') {
      const props: Program['styles'][number]['props'] = []
      eachLine(block, (propLine) => {
        const pr = lineRaw(propLine)
        const m = /^([A-Za-z][\w-]*)\s+is\s+(.+)$/.exec(propLine.text)
        if (m) props.push({ name: sub(pr, 0, m[1]!.length), value: unquote(sub(pr, propLine.text.length - m[2]!.length)) })
        else unknownLine(propLine, [])
      })
      program.styles.push({ selector: sub(r, 5), props })
    } else if (word === 'show') {
      const element = parseShow(line, block, diagnostics, unknownLine)
      if (element) program.body.push(element)
    } else if (ELEMENT_LEVEL_WORDS.includes(word)) {
      diagnostics.push(diag('SYN102', spanAt(r, 0, word.length), { phrase: word }))
    } else {
      unknownLine(line, TOP_LEVEL_WORDS)
    }
  })

  return { program, diagnostics }
}

function parseShow(
  line: Line,
  block: Line[],
  diagnostics: Diagnostic[],
  unknownLine: (line: Line, words: string[]) => void,
): ElementNode | undefined {
  const r = lineRaw(line)
  const m = /^show\s+(?:a|an)\s+([A-Za-z][\w-]*)/.exec(line.text)
  if (!m) {
    diagnostics.push(diag('SYN003', r.span, { suggestion: undefined }))
    return undefined
  }
  const element: ElementNode = {
    kind: slice(r, m[0].length - m[1]!.length, m[0].length),
    withs: [],
    attrs: [],
    events: [],
    children: [],
  }

  // Optional "text", then clauses: bound to NAME, for each X in LIST, if CONDITION.
  const rest = slice(r, m[0].length)
  const open = rest.text.length - rest.text.trimStart().length
  let tail = rest
  if (rest.text[open] === '"') {
    const close = rest.text.indexOf('"', open + 1)
    if (close >= 0) {
      element.text = slice(rest, open + 1, close)
      tail = slice(rest, close + 1)
    }
  }
  const clauses = [...tail.text.matchAll(/(^|\s)(bound to|for each|if)(?=\s|$)/g)]
  const junkEnd = clauses[0]?.index ?? tail.text.length
  const junk = sub(tail, 0, junkEnd)
  if (junk.text !== '') diagnostics.push(diag('SYN003', junk.span, { suggestion: undefined }))
  clauses.forEach((c, k) => {
    const start = c.index + c[1]!.length + c[2]!.length
    const body = sub(tail, start, clauses[k + 1]?.index ?? tail.text.length)
    if (c[2] === 'bound to') element.boundTo = body
    else if (c[2] === 'if') element.cond = body
    else {
      const fe = /^([A-Za-z_]\w*)\s+in\s+(.+)$/.exec(body.text)
      if (fe) element.forEach = { name: sub(body, 0, fe[1]!.length), list: sub(body, body.text.length - fe[2]!.length) }
      else diagnostics.push(diag('SYN003', body.span, { suggestion: undefined }))
    }
  })

  eachLine(block, (child, childBlock) => {
    const cr = lineRaw(child)
    const word = /^\S+/.exec(child.text)![0]
    if (word === 'with' || word === 'has') {
      const body = sub(cr, word.length)
      const pieces = word === 'with' ? splitWord(body, 'and') : [body]
      for (const piece of pieces) {
        const pm = /^([A-Za-z][\w-]*)\s+(.+)$/s.exec(piece.text)
        if (!pm) {
          diagnostics.push(diag('SYN003', piece.span.end > piece.span.start ? piece.span : cr.span, { suggestion: undefined }))
          continue
        }
        const entry = { name: sub(piece, 0, pm[1]!.length), value: unquote(sub(piece, piece.text.length - pm[2]!.length)) }
        ;(word === 'with' ? element.withs : element.attrs).push(entry)
      }
    } else if (word === 'when') {
      const wm = /^when\s+([A-Za-z]+)\s*,\s*(.*)$/.exec(child.text)
      if (wm && wm[2]!.trim() !== '') {
        element.events.push({
          event: slice(cr, child.text.indexOf(wm[1]!, 4), child.text.indexOf(wm[1]!, 4) + wm[1]!.length),
          body: sub(cr, child.text.length - wm[2]!.length),
        })
      } else diagnostics.push(diag('SYN003', cr.span, { suggestion: undefined }))
    } else if (word === 'show') {
      const nested = parseShow(child, childBlock, diagnostics, unknownLine)
      if (nested) element.children.push(nested)
    } else {
      unknownLine(child, ELEMENT_LEVEL_WORDS)
    }
  })
  return element
}
