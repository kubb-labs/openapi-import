import type { Adapter } from 'kubb/kit'
import * as yaml from 'yaml'

/**
 * A range in the spec text, as `[start, end)` offsets.
 */
export type Range = { start: number; end: number }

const toRange = ([start, end]: yaml.Range): Range => ({ start, end })

const unescapeToken = (token: string) => token.replaceAll('~1', '/').replaceAll('~0', '~')

/**
 * The range of the scalar value at `pointer`, such as the target of a `$ref`. `@kubb/adapter-oas` places keys only.
 */
function findValue(document: yaml.Document, pointer: string): Range | undefined {
  const tokens = pointer.replace(/^#/, '').split('/').slice(1).map(unescapeToken)
  const node = tokens.reduce<unknown>((at, token) => {
    if (yaml.isMap(at)) return at.items.find((item) => yaml.isScalar(item.key) && String(item.key.value) === token)?.value
    if (yaml.isSeq(at)) return at.items[Number(token)]
    return undefined
  }, document.contents)
  return yaml.isScalar(node) && node.range ? toRange(node.range) : undefined
}

/**
 * Maps JSON pointers to ranges in the spec with the `locate` of the adapter the build ran with, the same lookup Kubb uses
 * for its diagnostics and Kubb Studio's source index. Without an adapter that has `locate`, keys get no range. With
 * `value`, the range is the scalar value of the key, read from the document the build already parsed.
 */
export function createLocator({
  document,
  content,
  adapter,
}: {
  document: yaml.Document
  content: string
  adapter: Adapter | undefined
}): (location: { pointer: string; ref?: string; value?: boolean }) => Range | undefined {
  return ({ pointer, ref, value }) => (value ? findValue(document, pointer) : adapter?.locate?.(content, { kind: 'schema', pointer, ref }))
}
