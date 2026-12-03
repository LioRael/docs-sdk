---
description: "Find the project settings that affect discovery, navigation, publication and checks."
---

# Configuration

A project containing only `content/pages` can build without a configuration file. Add `docs.config.ts` at the project root for the first setting that differs from the default. Use `defineConfig` from `@docs-sdk-dev/site/config` to check settings in your editor.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: {
    title: "Operations handbook",
    url: "https://docs.example.org/handbook/",
    navigation: { sidebar: "section" },
  },
})
```

| Setting                | When to use it                                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `site.title`           | Names the site in the header, page titles and agent index. The default is “Documentation”.                                 |
| `site.url`             | Sets the public origin and optional path prefix. An absolute URL enables the sitemap and canonical URLs.                   |
| `site.editUrl`         | Sets the edit-link pattern. Include `{path}` for the source file.                                                          |
| `site.pageActions`     | Chooses the page actions readers see: `copy`, `chatgpt`, `claude`, or `false` for none. The default offers all three.      |
| `site.theme`           | Sets appearance, tokens, renderers or layout. Start with [appearance](/site/appearance/).                                  |
| `site.navigation`      | Controls sidebar scope, titles and named navigation views. Folder ordering belongs in `_meta.json`.                        |
| `dimensions`, `scopes` | Declare editions globally or in a specific scope.                                                                          |
| `preferences`          | Declare choices that select instructions within an edition.                                                                |
| `resourceDiscovery`    | Override the roots, include patterns or exclude patterns used to find resource files. Patterns use project-relative paths. |
| `components`           | Register named MDX components with portable output.                                                                        |
| `contracts`            | Set check severities and justified exceptions.                                                                             |
| `redirects`            | Map an old route to its current destination.                                                                               |
| `publication`          | Select delivery targets. The default builds a full website.                                                                |

Use files under `content/` for resources. The default discovery recognizes `.template`, `.source`, `.connection`, `.view`, `.collection`, `.component`, `.context` and `.extension` files ending in `.ts`, `.mts`, `.js` or `.mjs`. These files can sit beside pages. Use `resourceDiscovery.roots` to choose other directories inside the project and `exclude` to omit a matching file. A project with `docs.inputs.json` must capture any custom directories outside the standard inputs. Embedded hosts can pass resource arrays directly. See [project structure](/get-started/project-structure/) and [extension activation](/framework/extensions/).

Run `docs validate` from the project root to compile the configuration and check links. Use `docs lsp` with a compatible editor for located authoring diagnostics. Consult the generated [DocsConfig declaration](/reference/api/site-config/) for field types and additional options.

## Connect an editor

Register the project-local `node_modules/.bin/docs` command with the arguments `lsp --root /absolute/path/to/manual` in an editor that supports the Language Server Protocol. Use stdio as the transport and attach the server to Markdown, MDX, JSON, TypeScript and TSX alongside your existing language servers.

Type a partial link, an MDX component name or a literal argument to `doc()` to see available targets. Hover over a reference to read its resolved identity and find its source. Find References includes supported literals and Markdown links in the project. Saving a file refreshes the project, including contributions from enabled extensions.

Editors that support versioned workspace edits can rename a supported reference using the same semantic preview as `docs move` and `docs rename`. Save open edits first. A document move keeps the document's identity and updates affected links. Use the CLI preview if a reference needs manual review.

For example, Neovim 0.11 can start the server directly from the project directory.

```lua
vim.filetype.add({ extension = { mdx = "mdx" } })
vim.lsp.config("docs_sdk", {
  cmd = { "node_modules/.bin/docs", "lsp" },
  filetypes = { "markdown", "mdx", "json", "typescript", "typescriptreact" },
  root_markers = { "docs.config.ts", "package.json" },
})
vim.lsp.enable("docs_sdk")
```

## Generate project types

For TypeScript authoring, run `docs typegen --project > docs.generated.d.ts` from the project root. Use a type-only import to check a literal against the IDs and props resolved by the project.

```ts
import type { DocumentId, SectionId } from "./docs.generated.js"

const document = "get-started/installation" satisfies DocumentId
const section = "body" satisfies SectionId<typeof document>
```

The declarations also cover Templates, Sources, Connections, Collections, Views, Context Keys, Dimensions, Components, semantic entities and enabled extensions. They are generated from the public authoring view. Regenerate after adding or removing files, changing dimension choices or updating extensions. The declaration file adds no runtime dependency.

## Capture deployment inputs

By default the producer discovers project inputs. If an unrelated application in the same repository frequently invalidates the documentation snapshot, add `docs.inputs.json` to the documentation project. Include imported configuration modules and data outside its standard content, site and public directories.

```json
{
  "schemaVersion": 1,
  "include": ["shared/brand.ts", "specs"],
  "environment": ["DOCS_PUBLIC_ORIGIN"]
}
```

The following config factory reads the origin captured by the build. Set it in the deployment environment before validation. A changed captured input requires a new snapshot.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig(({ environment }) => ({
  site: { title: "Handbook", url: environment.DOCS_PUBLIC_ORIGIN ?? undefined },
}))
```
