import * as yaml from 'yaml'

/**
 * A range in the spec text, as `[start, end)` offsets.
 */
export type Range = { start: number; end: number }

const toRange = ([start, end]: yaml.Range): Range => ({ start, end })

const unescapeToken = (token: string) => token.replaceAll('~1', '/').replaceAll('~0', '~')

/**
 * The range of the scalar value at `pointer` in the parsed spec, such as the target of a `$ref`. Keys come from the
 * adapter's `locate`, which does not place values.
 */
export function locateValue(document: yaml.Document, pointer: string): Range | undefined {
  const tokens = pointer.replace(/^#/, '').split('/').slice(1).map(unescapeToken)
  const node = tokens.reduce<unknown>((at, token) => {
    if (yaml.isMap(at)) return at.items.find((item) => yaml.isScalar(item.key) && String(item.key.value) === token)?.value
    if (yaml.isSeq(at)) return at.items[Number(token)]
    return undefined
  }, document.contents)
  return yaml.isScalar(node) && node.range ? toRange(node.range) : undefined
}
