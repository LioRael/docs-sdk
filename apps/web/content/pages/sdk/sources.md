---
dimensions: { locale: en }
description: "Connect captured inputs, discover records and publish Source facts and assets."
---

# Connect and discover source records

Start with what the producer needs to read. If a directory already holds finished pages, use file discovery and a Source View. If the input is structured data, use a Source to extract records. Besides records, a Source can return facts, relations, diagnostics and assets directly. Register a Source that publishes them in `sources` on the project or Extension. A Source that returns only facts creates no document. Records become pages only through a Collection.

| Responsibility                                             | Resource                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Describe an input location or specific external connection | Connection, such as a colocated `.connection.ts` or a tracked HTTP source declaration |
| Enumerate eligible resources in a project capture          | File discovery or the adapter's `discover` function                                   |
| Extract typed data and identify source provenance          | Source                                                                                |
| Emit compiler facts, relations, findings or assets         | Source                                                                                |
| Select records and optionally structure their pages        | [Collection and Template](/sdk/composition/)                                          |
| Give readers a filtered or composed presentation           | View                                                                                  |

A Connection object groups settings. The adapter uses those settings to read input. Files with `.source.ts`, `.collection.ts` or `.view.ts` suffixes can be colocated with the content they serve. See [external extensions](/sdk/extensions/) if the source belongs to another package.

## Capture remote and database inputs

| Input                                | Use                                                                                                                                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Local Markdown, MDX or document JSON | `files(pattern, { exclude })` from `@docs-sdk-dev/core/authoring`.                                                                                                                         |
| HTTP JSON                            | Declare a named capture, run `docs sources sync NAME`, and retain its lock. [HTTP example](https://github.com/LioRael/docs-sdk/tree/main/examples/http-source)                             |
| Git or GitHub repository             | Use `pinGitSource`, `restoreGitSource` and `openGitSource` from `@docs-sdk-dev/node/git-source` for a fixed commit.                                                                        |
| Database                             | Export the needed data into a validated snapshot with a deterministic query. [SQLite example](https://github.com/LioRael/docs-sdk/tree/main/examples/database)                             |
| Notion, Contentful and Sanity        | Read captured JSON using `notionDocs`, `notionBlocks`, `contentfulEntries` or `sanityDocuments` from `@docs-sdk-dev/core/sources`. Select the adapter matching the shape of the export.    |
| GitHub Releases                      | Use `githubReleases({ file })` with captured release JSON.                                                                                                                                 |
| Agent Skills                         | Use `skillDocs()` from `@docs-sdk-dev/core/presets` for local or pinned Git `SKILL.md` files. [Agent Skills guide](/site/skills/)                                                          |
| Tabular data, schemas and registries | Use `dataRecords` for captured JSON or CSV, `configuration` for JSON Schema fields, and `registry` for a Docs SDK registry catalog. [Configuration references](#configuration-environment) |
| Storybook and design tokens          | Use `storybook` or `storybookCatalog` for index entries, and `designTokens` or `designTokenCatalog` for captured token definitions.                                                        |
| Declaration files and OpenAPI        | Use the [TypeScript and OpenAPI Sources](/framework/generation/) against the input your release actually ships.                                                                            |

Preserve the lock or input revision so another checkout can reproduce the compilation. Put authenticated requests in the synchronization process. The build reads the verified snapshot and enforces the source grants. The Reader sees published data and provenance.

## Rebuild from a pinned Git directory [#rebuild-git-source]

Declare a named source with `repository`, `ref` and the documentation `directory` in `docs.sources.json`. Run `docs sources sync handbook` to resolve the configured ref and write its lock. Commit that lock. On a new build host, run `docs sources restore handbook` with access to the repository, then build against the restored bytes. Restore uses the locked commit even if the original branch advances.

Use `files()` when the finished pages already live in the project capture. Use `githubReleases({ file })` when the source is captured GitHub Releases JSON and the output should follow release records. To test a Git pin, advance the upstream ref and verify the restored document and asset still match the first build before synchronizing again.

## Publish a captured CMS guide [#publish-cms-guide]

Select the adapter for the captured response. `notionDocs` builds a document from one parent's direct blocks. `sanityDocuments` reads GROQ result rows, and `contentfulEntries` reads one complete entries response in the selected locale. The adapters retain upstream IDs and input revisions. Choose fields intended for distribution, because selected source records become published facts.

The [CMS consumer](https://github.com/LioRael/docs-sdk/tree/main/examples/cms) connects the adapters to Collections and `cmsTemplate()`. To reproduce one captured input, configure its capture in `docs.sources.json` and run `docs sources sync <name>` followed by `docs build`. A local JSON fixture can supply the same adapter's `file`. Verify one article's portable output and source fact from a separate Reader. Use a custom projection for unsupported blocks, rich references or nested objects.

## Publish reference pages from a catalog [#publish-catalog-reference]

Use the [Storybook example](https://github.com/LioRael/docs-sdk/tree/main/examples/storybook) to turn a captured Storybook index into a reference. Register `storybookCatalog({ scope, index, url }).source`, then select entry IDs through that catalog's `reference(entryIds)` in `collections`. Unselected entries remain facts. Each selected page links to Storybook and retains the input revision. The capture supplies metadata. The URL still needs to serve its own Storybook preview.

For one captured file, register the `source` returned by `designTokenCatalog({ scope, source, title })` and add its `reference()` to `collections`. Use `designTokens({ source })` when the template needs one record per token.

## Publish configuration and environment references [#configuration-environment]

`configurationDocs()` and `environmentDocs()` from `@docs-sdk-dev/core/presets` each publish one reference page:

```ts
import { configurationDocs, environmentDocs } from "@docs-sdk-dev/core/presets"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  extensions: [
    configurationDocs({ source: "content/app.schema.json" }),
    environmentDocs({ source: ".env.example" }),
  ],
})
```

`/configuration/` lists every JSON Schema property, nested properties as dotted names such as `tls.cert`, with their type, required state, default, description, allowed values and limits. Local `$ref` targets are followed. `/environment/` lists each variable of the example file with its value as an example and the comment lines directly above it as its description. A column appears only when the source declares it, so an example file never shows types, defaults or required states. Pass a JSON Schema to `environmentDocs()` to document those.

`environmentDocs()` accepts only `.env.example`, `.env.sample`, `.env.template`, `.env.defaults` or a JSON file, and stops with `DOCS_SOURCE_INVALID` for a real `.env` file. It never reads the process environment. Both pages show the source file and its revision beside the outline as a `source` [presentation item](/site/presentation/). Change `scope`, `title` and `description`, or pass a `template` that extends `referenceTemplate()`. The `configuration()` Source still publishes each property as a semantic fact for queries.

## Publish a design system [#design-system]

Start with the [token example](https://github.com/LioRael/docs-sdk/tree/main/examples/tokens) or add these files to a project. The `link` token takes its color from `accent`. Change the accent and rebuild to check that both samples change together.

```json title="content/sources/site.tokens.json"
{
  "accent": { "$type": "color", "$value": "#4e44a8" },
  "link": { "$value": "{accent}" },
  "gap": { "$type": "dimension", "$value": { "value": 8, "unit": "px" } }
}
```

Add the collection to `docs.config.ts`.

```ts
import { designSystemDocs } from "@docs-sdk-dev/core/sources"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  collections: [designSystemDocs()],
})
```

Run `docs build` and open `/tokens/reference/`. The page groups samples by type, lists inputs and links to the JSON facts. Its CSS download includes only supported custom properties. For example, the alias becomes `--link: #4e44a8`. Check the original expression and source in JSON, or run `docs entity token:tokens/link` to inspect the dependency. Font samples use fonts installed on the reader's device.

- **Select files.** The defaults match captured `**/*.tokens.json` and `**/tokens.json` files. Set `include` and `exclude` to arrays of patterns to narrow discovery. Use separate `scope` values for independent sets. Cross-file aliases resolve within each set. For `DOCS_TOKEN_SOURCE`, inspect the named file for duplicate paths, missing targets or cycles. Use `"$extends": "{base}"` to inherit a group. A local JSON Pointer such as `{"$ref":"#/gap/$value/value","$type":"number"}` reads the numeric part of the gap above. External references are rejected.
- **Read other formats.** Set `include: ["**/*.tokens.css", "**/*.tokens.ts", "**/*.tokens.js"]` to opt in. Use static CSS blocks with unique names, for example `:root { --radius: 8px; --small: var(--radius); }`. A local module can supply `export default { brand: { $type: "color", $value: "#334455" } }`. The build executes modules, so match only trusted project files. For other formats, return a token tree from `adapter({ source, text })`. Return `undefined` to use the built-in reader. The [StyleX example](https://github.com/LioRael/docs-sdk/tree/main/examples/tokens) reads the JSON color map supplied to `stylex.defineVars`. Export conditional styles as separate files. The CSS reader accepts root variables and leaves media queries and the cascade to your stylesheet toolchain.
- **Publish variants.** Put the two versions of `site.tokens.json` under `content/sources/@scheme=light/` and `content/sources/@scheme=dark/`. Declare `scheme` as an edition with values `light` and `dark` in `dimensions`. Keep shared spacing in `content/sources/layout.tokens.json`. Each edition gets its own facts, samples and downloads.
- **Change the page.** Pass a registered example ID as `preview` to show the tokens in use. Use `templateConfig` to reorder the `preview`, `values`, `sources` and `exports` sections. For a different layout, extend `designSystemTemplate` with `extendTemplate` or pass a replacement `template` that consumes `DesignSystemData`.

## Write a source adapter

Use `defineSource({ discover, extract })` when enumeration and extraction are separate. A discover result includes a stable ID and source path. Extract the record through `context.read` so input revisions can be tracked. If the adapter needs reusable validated options, provide their Standard Schema plus either `load(options, context)` or the configured `discover` and `extract` pair. Supply a `record` schema when adapter outputs need validation too.

Share the same Source instance among Collections to reuse extraction. A build loads each instance once per scope, selection and set of route parameters.

Call `await context.readSource(other)` to compose Sources. It returns the complete output of another Source from the same capture: records, facts, relations, assets and diagnostics. The other Source runs with its `sourceId` as its scope, or with the caller's scope when it has no ID. Pass `{ scope }` to choose another. Reading a Source does not publish its output. Register it in `sources` or a Collection when its own facts or pages should appear.

The consuming Source inherits what it read. Its records, facts and assets carry the access rules of the upstream records, facts, assets and protected Collections. Its receipt includes the upstream input reads, and `docs sources inspect` names the upstream Source. A cached consumer runs again when an upstream output changes. It is cached only when each upstream Source is registered once under its `sourceId` and returns portable data. A Source that reaches itself through `readSource` fails with `DOCS_SOURCE_CYCLE`.

Each output must use unique record keys and fact IDs (`DOCS_SOURCE_CONFLICT`) and unique relative asset paths (`DOCS_SOURCE_ASSET`). A diagnostic with `error` severity stops the build at its location. When a Source declares `inputs`, reading any other path fails with `DOCS_SOURCE_INPUT`. Keep byte access in the adapter and avoid credentials in record data, page source or output metadata. A Source that returns a credential it read fails with `DOCS_SOURCE_SECRET`.

An adapter can opt into scalar predicate pushdown with `acceptsSelection: true`. When the host supplies `context.selection`, return the exact predicate as `appliedWhere` after executing it. A receipt records the applied stage. The host keeps complete candidates for views that need edition or access resolution before filtering and paging.

## Inspect build and cache behavior

Run `docs sources inspect` to view input paths, revisions, upstream Sources and emitted output revisions. An adapter using a `cache` policy with `inputs: "context"` promises deterministic records from tracked reads and options. Use its version to invalidate the cache when extraction changes. Treat cancellation as cooperative and pass the adapter's `signal` to long-running work. When a capture fails, inspect its diagnostics and the active lock before retrying. A failed candidate build leaves the prior publication available.

An installed-declaration extractor can opt into the host’s `memoizeDeclarations`. Key the extraction by its implementation and options, return portable data, and read every declaration and package manifest through the supplied reader. The host revalidates successful and missing probes across builds. Resolve project data separately through the ordinary Source inputs.

## Generate a Blood API reference [#blood-reference]

With `@docs-sdk-dev/blood` installed, run `npx docs-blood --cwd ../library --out content/api/blood.json` from your docs project. To capture the installed Blood standard library instead, replace `--cwd ../library` with `--stdlib`. Add the collection to `docs.config.ts`.

```ts
import { bloodReference } from "@docs-sdk-dev/blood"

export default {
  collections: [bloodReference({ id: "library", scope: "api", input: "content/api/blood.json" })],
}
```

Run `npx docs build` to generate one page per namespace under `/api/`. Commit the JSON to build without the compiler. If the snapshot includes other workspace members, capture again from the workspace root with `--directory pkg/library`. See [Blood references](/reference/api/blood/) and [compiler capture](/reference/api/blood-capture/).

## Publish GraphQL and AsyncAPI references [#schema-sources]

The schema entries below are available since 0.4.0. Check the package’s installed exports before using them. [Package compatibility](/reference/compatibility/)

Use a schema Source when your documentation needs to refer to declared types or event contracts. Put the schema bytes under the project and add the Sources to the `collections` in `docs.config.ts`. Install `@docs-sdk-dev/openapi` and its optional `graphql` peer if using the GraphQL entry.

```ts title="docs.config.ts"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { asyncapi, schemaReferenceTemplate } from "@docs-sdk-dev/openapi/asyncapi"
import { graphql } from "@docs-sdk-dev/openapi/graphql"

export default {
  collections: [
    defineCollection({
      id: "events",
      from: asyncapi("api/streetlights.yaml"),
      template: schemaReferenceTemplate(),
    }),
    defineCollection({ id: "store", from: graphql("api/store.graphql") }),
  ],
}
```

This publishes reference pages for the AsyncAPI 3 specification, channels and operations. Send and receive operations link to a channel declared in the same captured file. The GraphQL collection publishes facts without article routes. It validates local schema SDL, combines type extensions and retains signatures, named type references and declaration locations. Both Sources read static inputs. A broken channel reference or invalid SDL reports `DOCS_ASYNCAPI_SCHEMA` or `DOCS_GRAPHQL_SCHEMA` with the source location.
