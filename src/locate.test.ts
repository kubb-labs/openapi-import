import { describe, expect, test } from 'vitest'
import { parseDocument } from 'yaml'
import { locateValue } from './locate.ts'

const source = ['components:', '  schemas:', '    Pet:', '      properties:', '        owner:', "          $ref: '#/components/schemas/Owner'", ''].join('\n')

describe('locateValue', () => {
  test('locates the value of a $ref', () => {
    const range = locateValue(parseDocument(source), '#/components/schemas/Pet/properties/owner/$ref')

    expect(range && source.slice(range.start, range.end)).toBe("'#/components/schemas/Owner'")
  })

  test('places no value for a key that is missing or not a scalar', () => {
    expect(locateValue(parseDocument(source), '#/components/schemas/Missing')).toBeUndefined()
    expect(locateValue(parseDocument(source), '#/components/schemas/Pet')).toBeUndefined()
  })
})
