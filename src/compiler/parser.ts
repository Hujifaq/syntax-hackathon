import type { Program } from './types.ts'

/** .syn text -> AST. Stub: always returns an empty program. */
export function parse(_source: string): Program {
  return { type: 'Program', body: [] }
}
