---
dimensions: { locale: en }
description: "Connect captured inputs, discover source records and compose native Sources with compilation Providers."
---

# Connect and discover source records

Start with what the producer needs to read. If a directory already holds finished pages, use file discovery and a Source View. If the input is structured data, use a Source to extract records. If it must emit facts, relations, diagnostics or assets during a compiler hook, use a Provider.

| Responsibility                                             | Resource                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Describe an input location or specific external connection | Connection, such as a colocated `.connection.ts` or a tracked HTTP source declaration |
| Enumerate eligible resources in a project capture          | File discovery or the adapter's `discover` function                                   |
| Extract typed data and identify source provenance          | Source                                                                                |
| Emit compiler facts, relations, findings or assets         | Provider                                                                              |
| Select records and optionally structure their pages        | [Collection and Template](/sdk/composition/)                                          |
| Give readers a filtered or composed presentation           | View                                                                                  |

A Connection object groups settings. The adapter uses those settings to read input. Files with `.source.ts`, `.collection.ts` or `.view.ts` suffixes can be colocated with the content they serve. See [external extensions](/sdk/extensions/) if the source belongs to another package.

## Capture remote and database inputs

| Input                                | Use                                                                                                                                                                                     |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local Markdown, MDX or document JSON | `files(pattern, { exclude })` from `@docs-sdk-dev/core/authoring`.                                                                                                                      |
| HTTP JSON                            | Declare a named capture, run `docs sources sync NAME`, and retain its lock. [HTTP example](https://github.com/LioRael/docs-sdk/tree/main/examples/http-source)                          |
| Git or GitHub repository             | Use `pinGitSource`, `restoreGitSource` and `openGitSource` from `@docs-sdk-dev/cli/git-source` for a fixed commit.                                                                      |
| Database                             | Export the needed data into a validated snapshot with a deterministic query. [SQLite example](https://github.com/LioRael/docs-sdk/tree/main/examples/database)                          |
| Notion, Contentful and Sanity        | Read captured JSON using `notionDocs`, `notionBlocks`, `contentfulEntries` or `sanityDocuments` from `@docs-sdk-dev/core/sources`. Select the adapter matching the shape of the export. |
| GitHub Releases                      | Use `githubReleases({ file })` with captured release JSON.                                                                                                                              |
| Tabular data, schemas and registries | Use `dataRecords` for captured JSON or CSV, `configuration` for JSON Schema fields, and `registry` for a Docs SDK registry catalog.                                                     |
| Storybook and design tokens          | Use `storybook` or `storybookCatalog` for index entries, and `designTokens` or `designTokenCatalog` for captured token definitions.                                                     |
| Declaration files and OpenAPI        | Use the [TypeScript and OpenAPI providers](/framework/generation/) against the input your release actually ships.                                                                       |

Preserve the lock or input revision so another checkout can reproduce the compilation. Put authenticated requests in the synchronization process. The build reads the verified snapshot and enforces the source grants. The Reader sees published data and provenance.

## Write a source adapter

Use `defineSource({ discover, extract })` when enumeration and extraction are separate. A discover result includes a stable ID and source path. Extract the record through `context.read` so input revisions can be tracked. If the adapter needs reusable validated options, provide their Standard Schema plus either `load(options, context)` or the configured `discover` and `extract` pair. Supply a `record` schema when adapter outputs need validation too.

Share the same Source instance among Collections to reuse extraction. A Source can join already registered Provider facts through `context.readProvider(id)`. Keep byte access in the adapter and avoid credentials in record data, page source or output metadata.

## Inspect build and cache behavior

Run `docs sources inspect` to view input paths, revisions and provider receipts. An adapter using a `cache` policy with `inputs: "context"` promises deterministic records from tracked reads and options. Use its version to invalidate the cache when extraction changes. Treat cancellation as cooperative and pass the adapter's `signal` to long-running work. When a capture fails, inspect its diagnostics and the active lock before retrying. A failed candidate build leaves the prior publication available.

## Publish GraphQL and AsyncAPI references [#schema-sources]

The schema entries below are available in the workspace distribution. Check the package’s installed exports before using them. [Package compatibility](/reference/compatibility/)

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
