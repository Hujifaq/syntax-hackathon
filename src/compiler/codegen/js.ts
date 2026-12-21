import { RUNTIME } from '../runtime.ts'
import type { PageIR } from '../types.ts'

const indent = (text: string, by: string) => text.split('\n').map((l) => by + l).join('\n')

/** The page's `<script>` content: runtime, state, bindings table and handlers. Empty for static pages. */
export function generateJs(ir: PageIR): string {
  if (ir.state.length === 0 && ir.bindings.length === 0 && ir.handlers.length === 0) return ''

  const state = ir.state.map(({ name, js }) => `${name}: ${js}`).join(', ')
  const bindings = ir.bindings.map(
    (b) =>
      `  { sel: "[data-b='${b.id}']", deps: ${JSON.stringify(b.deps)}, run: (el) => {\n${indent(b.lines.join('\n'), '      ')}\n    } },`,
  )
  const handlers = ir.handlers.map(
    (h) => `on("[data-on='${h.id}']", ${JSON.stringify(h.event)}, ($event, el) => {\n${indent(h.lines.join('\n'), '  ')}\n});`,
  )
  const js = [
    RUNTIME,
    '',
    `const s = createState({ ${state} }, flush);`,
    `const bindings = [\n${bindings.join('\n')}\n];`,
    ...handlers,
    'flush(null);',
  ].join('\n')
  return js.replace(/<\/script/gi, '<\\/script')
}
