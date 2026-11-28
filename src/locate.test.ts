import { describe, expect, test } from 'vitest'
import { adapterOas } from '@kubb/adapter-oas'
import { parseDocument } from 'yaml'
import { createLocator } from './locate.ts'

const source = [
  'components:',
  '  schemas:',
  '    Pet:',
  '      properties:',
  '        owner:',
  "          $ref: '#/components/schemas/Owner'",
  '    a/b:',
  '      type: string',
  '',
].join('\n')
const locator = createLocator({ document: parseDocument(source), content: source, adapter: adapterOas() })
const text = (range: { start: number; end: number } | undefined) => range && source.slice(range.start, range.end)

describe('createLocator', () => {
  test('locates keys and unescapes JSON pointer tokens', () => {
    expect(text(locator.locate({ pointer: '#/components/schemas/Pet/properties/owner' }))).toBe('owner')
    expect(text(locator.locate({ pointer: '#/components/schemas/a~1b' }))).toBe('a/b')
  })

  test('falls back to the first usage of an unresolved $ref', () => {
    expect(text(locator.locate({ pointer: '#/components/schemas/Owner', ref: '#/components/schemas/Owner' }))).toBe("'#/components/schemas/Owner'")
    expect(locator.locate({ pointer: '#/components/schemas/Missing' })).toBeUndefined()
  })

  test('places no key without an adapter that has locate', () => {
    const withoutAdapter = createLocator({ document: parseDocument(source), content: source, adapter: undefined })
    expect(withoutAdapter.locate({ pointer: '#/components/schemas/Pet' })).toBeUndefined()
  })

  test('locates the value of a $ref', () => {
    expect(text(locator.locateValue('#/components/schemas/Pet/properties/owner/$ref'))).toBe("'#/components/schemas/Owner'")
  })
})
