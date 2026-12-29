<div align="center">
  <a href="https://kubb.dev" target="_blank" rel="noopener noreferrer">
    <img src="https://kubb.dev/og.png" alt="Kubb banner">
  </a>

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![Stars][stars-src]][stars-href]
[![License][license-src]][license-href]
[![Node][node-src]][node-href]
[![OC Backers][oc-backers-src]][oc-backers-href]

<h4>
<a href="https://kubb.dev/docs/5.x/integrations/openapi-import" target="_blank">Documentation</a>
<span> · </span>
<a href="https://github.com/kubb-labs/openapi-import/issues/" target="_blank">Report Bug</a>
<span> · </span>
<a href="https://github.com/kubb-labs/openapi-import/issues/" target="_blank">Request Feature</a>
</h4>
</div>

> [!IMPORTANT]
> **We are looking for maintainers.** Want to help shape Kubb? Email [kubb@kubb.dev](mailto:kubb@kubb.dev) or chat with us on [Discord](https://discord.gg/shfBFeczrm).

<br />

# openapi-import

Import an OpenAPI spec in TypeScript and get types for it, without generating any files. Given `petStore.openapi.yaml`:

```yaml
components:
  schemas:
    Pet:
      type: object
      required: [name]
      properties:
        name: { type: string }
        status: { type: string, enum: [available, pending, sold] }
```

Import its types by name:

```ts
import type { Pet } from './petStore.openapi.yaml'

const pet: Pet = { name: 'Rex', status: 'available' }
```

Autocomplete, type errors and go to definition come straight from the spec. When the spec changes, the types change with it.

> [!WARNING]
> Experimental. It needs TypeScript 7.1 or later, which adds [content mappers](https://github.com/microsoft/typescript-go/pull/4712): packages that tell the compiler how to read a file type it does not know.

## Why

Most projects turn an OpenAPI spec into TypeScript with a code generator. You run it every time the spec changes, decide whether to commit the output, and land in generated code when you go to definition.

`openapi-import` skips that step. The spec is the module you import, so there is nothing to regenerate, and the editor links every type back to its key in the spec.

## Setup

### Install

You need TypeScript 7.1 or later and Node 22.12 or later. Kubb v6 needs Node 24.11 or later. Kubb generates the types:

```bash
pnpm add -D openapi-import kubb typescript
```

### TypeScript

Register the mapper in `tsconfig.json`:

```json
{
  "contentMappers": [{ "package": "openapi-import" }]
}
```

It maps `.openapi.yaml` and `.openapi.yml`. To use other endings, add an `extensions` list to the entry. The list replaces these two, so repeat the ones you still need.

TypeScript runs the mapper only with `--runExternalCode`, so pass it to `tsc`:

```json
{
  "scripts": {
    "typecheck": "tsc --noEmit --runExternalCode"
  }
}
```

With npm, `tsc` runs TypeScript 6. Use `node node_modules/typescript/bin/tsc` in the script instead.

### Editor

In VS Code, install the [TypeScript 7 extension](https://marketplace.visualstudio.com/items?itemName=TypeScriptTeam.native-preview) and point it at the TypeScript in your project, so the editor and `tsc` use the same version:

```jsonc
// .vscode/settings.json
{
  "js/ts.experimental.useTsgo": true,
  "js/ts.tsdk.path": "./node_modules/typescript",
}
```

Then trust the workspace. VS Code ignores content mappers in a workspace you don't trust.

### Bundler

Types need no bundler setup. To import values such as Zod schemas, see [Use values at run time](#use-values-at-run-time).

[`examples/pet-store`](./examples/pet-store) has a working TypeScript setup.

## What you can import

Each schema and operation in the spec becomes a type. Schema types keep the name of their key in the spec:

| Import                                                        | Comes from                                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `Pet`                                                         | `components.schemas.Pet`                                                  |
| `Pet['name']`                                                 | `properties.name` under `Pet`, nested objects and arrays of them included |
| `orderStatusEnum`, `OrderStatusEnumKey`                       | the `status` property the enum came from                                  |
| `GetPetByIdResponse`, `GetPetByIdOptions`                     | the `get` operation under `/pet/{petId}`                                  |
| `GetPetByIdPath`, `FindPetsByStatusQuery`, `DeletePetHeaders` | the operation's `parameters`                                              |
| `GetPetByIdStatus404`                                         | `responses.404`                                                           |
| `AddPetBody`                                                  | the operation's `requestBody`                                             |

## Editor support

- Hover, go to definition and find references jump from each name in the table to its key in the spec.
- Renaming a schema type renames its key in the spec, and the `$ref`s on a property, an array item or a schema alias that point at it. Update other `$ref`s, such as inside `allOf` or a response, yourself.
- [Spec errors](#errors) show in the spec, on the line that causes them.
- A `$ref` to another file, such as `./schemas/pet.yaml`, is read from disk. Editing that file updates the types and errors, the same as editing the spec.

## Errors

A mistake in the spec is a TypeScript error at its place in the spec, in the editor and in CI:

```
$ tsc --noEmit --runExternalCode
petStore.openapi.yaml:336:17 - error kubb0: Could not find a definition for #/components/schemas/Categry.

336           $ref: '#/components/schemas/Categry'
                    ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
```

## Add Zod schemas and more

Add a `kubb.config.ts` to get more than types from the same import, such as Zod schemas from `@kubb/plugin-zod`. Any [Kubb plugin](https://kubb.dev/extensions/kind/plugins) works. List `pluginTs()` too, to keep the types:

```bash
pnpm add -D @kubb/plugin-ts @kubb/plugin-zod
pnpm add zod
```

```ts
// kubb.config.ts
import { pluginTs } from '@kubb/plugin-ts'
import { pluginZod } from '@kubb/plugin-zod'
import { defineConfig } from 'kubb/config'

export default defineConfig({
  output: { path: './src/gen' },
  plugins: [pluginTs(), pluginZod()],
})
```

Put the config next to `tsconfig.json` or in a parent folder. The editor picks up changes to it. With several configs, a spec uses the one whose `input` points at it.

## Use values at run time

`tsc` only checks types and does not emit the spec as JavaScript. Values such as `petSchema` need your bundler to load the spec. Add `kubb()` to its `plugins`, without a `config` option, so it reads the same `kubb.config.ts`:

```ts
// vite.config.ts
import kubb from 'kubb/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [kubb()],
})
```

Each bundler has its own import:

| Bundler  | Import                             |
| -------- | ---------------------------------- |
| Vite     | `import kubb from 'kubb/vite'`     |
| Rollup   | `import kubb from 'kubb/rollup'`   |
| Rolldown | `import kubb from 'kubb/rolldown'` |
| webpack  | `import kubb from 'kubb/webpack'`  |
| Rspack   | `import kubb from 'kubb/rspack'`   |
| esbuild  | `import kubb from 'kubb/esbuild'`  |

The types and the values then come from the same import:

```ts
import { type GetPetByIdPath, type GetPetByIdResponse, petSchema } from './petStore.openapi.yaml'

export async function getPetById({ petId }: GetPetByIdPath): Promise<GetPetByIdResponse> {
  const response = await fetch(`https://petstore3.swagger.io/api/v3/pet/${petId}`)

  return petSchema.parse(await response.json())
}
```

Leave `input` out of the config to import specs only. With an `input`, the bundler also writes the generated files at build time. Restart the bundler after you change the config.

## Limits

- Code a plugin writes to a separate file, such as a bundled client runtime, is not included. Point imports like a client's `importPath` at a package.
- Properties of operation types don't link to the spec, and renaming one doesn't rename its key.
- Files that `kubb.config.ts` imports are not watched. Restart the TypeScript server after you change them.
- A `$ref` to a URL is fetched on each rebuild but not watched. Edit the spec or restart the TypeScript server to pick up a change to it.
- `$ref` files are watched from the start for specs under the `tsconfig.json` folder. For a spec outside it, they are watched from the next time the project reloads, such as after a change to `kubb.config.ts`.
- A JSON spec can't use an extension that ends in `.json`, such as `.openapi.json`. TypeScript refuses it with error TS18066 because `.json` is a built-in extension. Give the file another ending, such as `.openapijson`, and list it in `extensions`.
- A changed spec rebuilds all of its types: about 0.4 s for a 10 KB spec and 2.6 s for a 1.4 MB spec.

## Sponsors

`openapi-import` is part of [Kubb](https://kubb.dev), an open source project funded entirely by sponsors. If you would like to support it:

- [Become a Sponsor on GitHub](https://github.com/sponsors/stijnvanhulle)

<p align="center">
  <a href="https://github.com/sponsors/stijnvanhulle">
    <img src="https://raw.githubusercontent.com/stijnvanhulle/sponsors/main/sponsors.svg" alt="My sponsors" />
  </a>
</p>

<!-- Badges -->

[npm-version-src]: https://shieldcn.dev/npm/v/openapi-import.svg?variant=secondary&size=xs&theme=zinc&mode=dark
[npm-version-href]: https://npmx.dev/package/openapi-import
[npm-downloads-src]: https://shieldcn.dev/npm/dm/openapi-import.svg?variant=secondary&size=xs&theme=zinc&mode=dark
[npm-downloads-href]: https://npmx.dev/package/openapi-import
[stars-src]: https://shieldcn.dev/github/stars/kubb-labs/openapi-import.svg?variant=secondary&size=xs&theme=zinc&mode=dark
[stars-href]: https://github.com/kubb-labs/openapi-import
[license-src]: https://shieldcn.dev/npm/license/openapi-import.svg?variant=secondary&size=xs&theme=zinc
[license-href]: https://github.com/kubb-labs/openapi-import/blob/main/LICENSE
[node-src]: https://shieldcn.dev/npm/node/openapi-import.svg?variant=secondary&size=xs&theme=zinc&mode=dark
[node-href]: https://npmx.dev/package/openapi-import
[oc-backers-src]: https://shieldcn.dev/opencollective/backers/kubb.svg?variant=secondary&size=xs&theme=zinc&mode=dark
[oc-backers-href]: https://opencollective.com/kubb
