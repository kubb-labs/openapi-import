import type { Adapter } from 'kubb/kit'
import * as yaml from 'yaml'

/**
 * A range in the spec text, as `[start, end)` offsets.
 */
export type Range = { start: number; end: number }

const toRange = ([start, end]: yaml.Range): Range => ({ start, end })

const unescapeToken = (token: string) => token.replaceAll('~1', '/').replaceAll('~0', '~')

export type LocatorOptions = {
  /** The spec the build parsed. */
  document: yaml.Document
  /** The spec text. */
  content: string
  /** The adapter the build ran with. Without one that has `locate`, keys get no range. */
  adapter: Adapter | undefined
}

/**
 * Maps JSON pointers to ranges in the spec. Keys go through the `locate` of the adapter the build ran with, the same
 * lookup Kubb uses for its diagnostics and Kubb Studio's code index. Values are read from the document the build parsed.
 *
 * @example
 * ```ts
 * const locator = createLocator({ document, content, adapter })
 * locator.locate({ pointer: '#/components/schemas/Pet' })
 * ```
 */
export class Locator {
  readonly #document: yaml.Document
  readonly #content: string
  readonly #adapter: Adapter | undefined

  constructor({ document, content, adapter }: LocatorOptions) {
    this.#document = document
    this.#content = content
    this.#adapter = adapter
  }

  /** The range of the key at `pointer`. An unresolved `ref` falls back to its first usage. */
  locate({ pointer, ref }: { pointer: string; ref?: string }): Range | undefined {
    return this.#adapter?.locate?.(this.#content, { kind: 'schema', pointer, ref })
  }

  /** The range of the scalar value at `pointer`, such as the target of a `$ref`. `@kubb/adapter-oas` places keys only. */
  locateValue(pointer: string): Range | undefined {
    const tokens = pointer.replace(/^#/, '').split('/').slice(1).map(unescapeToken)
    const node = tokens.reduce<unknown>((at, token) => {
      if (yaml.isMap(at)) return at.items.find((item) => yaml.isScalar(item.key) && String(item.key.value) === token)?.value
      if (yaml.isSeq(at)) return at.items[Number(token)]
      return undefined
    }, this.#document.contents)
    return yaml.isScalar(node) && node.range ? toRange(node.range) : undefined
  }
}

export function createLocator(options: LocatorOptions): Locator {
  return new Locator(options)
}
