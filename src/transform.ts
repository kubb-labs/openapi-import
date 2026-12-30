import { readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import ts from '@typescript/typescript6'
import type { UserConfig } from 'kubb'
import { type Adapter, type ast, Hookable, type KubbHooks } from 'kubb/kit'
import { pluginTs, pluginTsName, resolverTs } from '@kubb/plugin-ts'
import { generateModule } from 'unplugin-kubb'
import { isMap, parseDocument } from 'yaml'
import { readOrNull } from './cache.ts'
import { locateValue } from './locate.ts'
import { createMappings, type Segment } from './mappings.ts'

/**
 * Parameters of the content mapper `transform` request.
 */
export type TransformParams = {
  fileName: string
  content: string
}

/**
 * The module TypeScript checks in place of the spec, and the segments linking it to the spec.
 */
export type TransformResult = {
  text: string
  extension: '.ts'
  mappings?: Array<Segment>
  diagnostics?: Array<{ messageText: string; start: number; length: number }>
  /**
   * The text of each file an external `$ref` read, by absolute path, or `null` when it is missing.
   * The server watches these files. It is not part of the protocol.
   */
  dependencies?: Record<string, string | null>
}

const isUrl = (source: string) => /^https?:\/\//i.test(source)

// shortcut: Kubb reads each file before this does, so an edit in between is stored as already built; read through Kubb if that shows up.
const toDependencies = (sources: Array<string>) => Object.fromEntries(sources.filter((source) => !isUrl(source)).map((file) => [file, readOrNull(file)]))

/**
 * The files that external `$ref`s in the spec at `fileName` read, with the spec as saved on disk.
 */
export async function readDependencies(fileName: string): Promise<Array<string>> {
  const document = parseDocument(await readFile(fileName, 'utf8'))
  if (document.errors.length || !isMap(document.contents)) return []

  const { sources } = await generateModule({ root: dirname(fileName), input: document.toJS(), config: { output: { path: '.' }, plugins: [] } })
  return sources.filter((source) => !isUrl(source))
}

const scanner = ts.createScanner(ts.ScriptTarget.Latest, true)

// A keyword such as `string` or `class` scans as a keyword, not an identifier, so it is not kept.
function isPlainIdentifier(name: string): boolean {
  scanner.setText(name)
  return scanner.scan() === ts.SyntaxKind.Identifier && scanner.getTokenEnd() === name.length
}

/**
 * Keeps a name that is already a valid type name as the spec wrote it (`pet`, `PET_STATUS`), so a
 * schema type matches its key and renames it. Composed names such as `getPetById Status 200` and
 * keys that are not identifiers keep the `@kubb/plugin-ts` PascalCase.
 */
const specName = (name: string) => (isPlainIdentifier(name) ? name : resolverTs.name(name))

/**
 * Lets `@kubb/plugin-ts` name schema types after their spec keys, unless the config sets its own `resolver.name`.
 */
function keepSpecCasing(config: UserConfig): UserConfig {
  return {
    ...config,
    plugins: config.plugins?.map((plugin) =>
      plugin.name === pluginTsName
        ? { ...plugin, options: { ...plugin.options, resolver: { name: specName, ...(plugin.options as { resolver?: object })?.resolver } } }
        : plugin,
    ),
  }
}

/**
 * The hooks that pass the adapter and the files of a build. After 6.0.0-beta.0, Kubb renames `kubb:build:start` to
 * `kubb:plugins:start` and `kubb:plugins:end` to `kubb:plugins:done`. An installed Kubb can declare only one name of a
 * pair, so all are typed here.
 */
type BuildHooks = Record<'kubb:build:start' | 'kubb:plugins:start', [context: { adapter: Adapter }]> &
  Record<'kubb:plugins:end' | 'kubb:plugins:done', [context: { files: ReadonlyArray<ast.FileNode> }]>

/**
 * Generates the module for one spec with `generateModule` from `unplugin-kubb`, the same one a
 * bundler loads. Without a config, only `@kubb/plugin-ts` runs. The spec text comes from the
 * request, so unsaved edits are checked too. It is parsed once and shared by the build, the
 * diagnostics and the mappings.
 */
export async function transform({ fileName, content }: TransformParams, config?: UserConfig): Promise<TransformResult> {
  const document = parseDocument(content)
  if (document.errors.length) {
    return {
      text: 'export {}',
      extension: '.ts',
      // yaml places an error in a cut-off spec one character past the end, and TypeScript refuses a whole response with such a range.
      diagnostics: document.errors.map((error) => {
        const [start, end] = error.pos.map((offset) => Math.min(offset, content.length)) as [number, number]
        return { messageText: error.message, start, length: end - start }
      }),
    }
  }

  // Kubb reads a string input as a file path, and throws on an empty one.
  if (!isMap(document.contents)) {
    return {
      text: 'export {}',
      extension: '.ts',
      diagnostics: [{ messageText: 'This file is not an OpenAPI spec. It is empty or its top level is not an object.', start: 0, length: 0 }],
    }
  }

  const hooks = new Hookable<Omit<KubbHooks, keyof BuildHooks> & BuildHooks>()
  const pointers = new Map<string, string>()
  // The adapter the build runs with places pointers in the spec, so any adapter with `locate` works.
  let adapter: Adapter | undefined
  for (const name of ['kubb:build:start', 'kubb:plugins:start'] as const) {
    hooks.hook(name, (context) => {
      adapter = context.adapter
    })
  }

  for (const name of ['kubb:plugins:end', 'kubb:plugins:done'] as const) {
    hooks.hook(name, ({ files }) => {
      for (const source of files.flatMap((file) => file.sources)) {
        if (source.name && source.pointer) pointers.set(source.name, source.pointer)
      }
    })
  }

  const { text, errors, sources } = await generateModule({
    root: dirname(fileName),
    input: document.toJS(),
    config: keepSpecCasing(config ?? { output: { path: '.' }, plugins: [pluginTs()] }),
    hooks,
  })

  const dependencies = toDependencies(sources)

  if (errors.length) {
    return {
      text: 'export {}',
      extension: '.ts',
      diagnostics: errors.map((error) => {
        const range = error.location && 'pointer' in error.location ? adapter?.locate?.(content, error.location) : undefined
        return { messageText: error.message, start: range?.start ?? 0, length: range ? range.end - range.start : 0 }
      }),
      dependencies,
    }
  }

  if (config && !text) {
    return {
      text: 'export {}',
      extension: '.ts',
      diagnostics: [{ messageText: 'kubb.config.ts generated no code for this spec. Add a plugin such as pluginTs().', start: 0, length: 0 }],
      dependencies,
    }
  }

  return {
    text,
    extension: '.ts',
    mappings: createMappings(
      text,
      content,
      { locate: (pointer) => adapter?.locate?.(content, { kind: 'schema', pointer }), locateValue: (pointer) => locateValue(document, pointer) },
      pointers,
    ),
    dependencies,
  }
}
