import { describe, expect, it } from 'vitest'
import { cssValue, generateCss, selectorToCss } from '../src/compiler/codegen/css.ts'
import { compile } from '../src/compiler/index.ts'

describe('cssValue', () => {
  it('adds px to a bare number', () => expect(cssValue('padding', '24')).toBe('24px'))
  it('keeps unitless properties as numbers', () => {
    expect(cssValue('opacity', '0.5')).toBe('0.5')
    expect(cssValue('line-height', '1.5')).toBe('1.5')
  })
  it('keeps values that already have a unit', () => {
    expect(cssValue('width', '50%')).toBe('50%')
    expect(cssValue('font-size', '2rem')).toBe('2rem')
  })
  it('removes the quotes around values with spaces', () => {
    expect(cssValue('box-shadow', '"0 2px 8px black"')).toBe('0 2px 8px black')
  })
})

describe('selectorToCss', () => {
  it('adds :hover for "when hovered"', () => expect(selectorToCss('button when hovered')).toBe('button:hover'))
  it('turns element words into tags', () => expect(selectorToCss('box')).toBe('div'))
  it('keeps classes', () => expect(selectorToCss('.done')).toBe('.done'))
})

describe('generateCss', () => {
  it('prints one property per line', () => {
    expect(generateCss([{ selector: '.a', decls: [['color', 'red'], ['opacity', '0.5']] }])).toBe('.a {\n  color: red;\n  opacity: 0.5;\n}')
  })
})

describe('style blocks and with lines', () => {
  it('apply the same unit rules', () => {
    const r = compile(`page "T"
style button when hovered
  opacity is 0.5
  margin is 8

show a box
  with padding 24 and max-width 320 and opacity 0.5 and border-radius 50%
`)
    expect(r.errors).toEqual([])
    expect(r.css).toBe('button:hover {\n  opacity: 0.5;\n  margin: 8px;\n}')
    expect(r.html).toContain('style="padding: 24px; max-width: 320px; opacity: 0.5; border-radius: 50%"')
  })
})
