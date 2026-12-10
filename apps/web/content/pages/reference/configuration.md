---
dimensions: { locale: en }
description: "Find the project settings that affect discovery, navigation, publication and checks."
---

# Configuration

A project containing only `content/pages` can build without a configuration file. Add `docs.config.ts` at the project root for the first setting that differs from the default. Use `defineConfig` from `@docs-sdk-dev/site/config` to check settings in your editor.

```ts twoslash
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
| `site.githubUrl`       | Adds a GitHub repository link to the default theme header.                                                                 |
| `site.editUrl`         | Sets the edit-link pattern. Include `{path}` for the source file.                                                          |
| `site.renderer`        | Selects the Site renderer. Use `"solid"` (default) or `"react"`.                                                           |
| `site.theme`           | Sets appearance, tokens, renderers or layout. Start with [appearance](/site/appearance/).                                  |
| `site.navigation`      | Controls sidebar scope, titles and named navigation views. Folder ordering belongs in `_meta.json`.                        |
| `dimensions`, `scopes` | Declare [editions and their source policies](/site/editions/) globally or within a scope.                                  |
| `resourceDiscovery`    | Override the roots, include patterns or exclude patterns used to find resource files. Patterns use project-relative paths. |
| `components`           | Register named MDX components with portable output.                                                                        |
| `contracts`            | Set check severities and justified exceptions.                                                                             |
| `redirects`            | Map an old route to its current destination.                                                                               |
| `publication`          | Select delivery targets. The default builds a full website.                                                                |

Use files under `content/` for resources. The default discovery recognizes `.template`, `.source`, `.connection`, `.view`, `.collection`, `.component`, `.context`, `.navigation` and `.extension` files ending in `.ts`, `.mts`, `.js` or `.mjs`. These files can sit beside pages. Use `resourceDiscovery.roots` to choose other directories inside the project and `exclude` to omit a matching file. A project with `docs.inputs.json` must capture any custom directories outside the standard inputs. Embedded hosts can pass resource arrays directly. See [project structure](/get-started/project-structure/) and [extension activation](/framework/extensions/).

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

```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig(({ environment }) => ({
  site: { title: "Handbook", url: environment.DOCS_PUBLIC_ORIGIN ?? undefined },
}))
```

## Project settings

These fields apply to the source distribution. Arrays can register trusted resources from an embedded host or a dynamically constructed project. For a file-based project, prefer the matching resource file whenever the discovery convention covers it. That keeps the declaration beside the files it uses. See [the declaration](/reference/api/site-config/#docsconfig) for exact types and overloads.

| Field                   | What it controls                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `access`                | Declares the access definition and its policy inputs. See [Access control](/site/access/).                                 |
| `assetAccess`           | Assigns policies to named assets independently of page policies.                                                           |
| `views`                 | Registers document or source views supplied by the project.                                                                |
| `connections`           | Makes named input connections available to trusted sources.                                                                |
| `templates`             | Registers template definitions by source and ID.                                                                           |
| `templateReplacements`  | Substitutes a template for a particular source and ID.                                                                     |
| `collections`           | Registers page collections or builds them from captured input and semantic entities.                                       |
| `sources`               | Adds source instances and supported provider objects.                                                                      |
| `resourceDiscovery`     | Sets the resource roots and include or exclude selectors.                                                                  |
| `metadata`              | Registers metadata contributions for the publication.                                                                      |
| `ogTemplates`           | Registers layouts for social preview cards.                                                                                |
| `ogRenderers`           | Registers custom social preview rendering implementations.                                                                 |
| `context`               | Defines available context keys, their defaults and binding policy.                                                         |
| `values`                | Supplies values and trusted computations to static projections.                                                            |
| `publication`           | Configures the delivery targets and their output.                                                                          |
| `extensions`            | Activates reusable bundles. Use `{ extension, mode: "defaults" }` for contributions that an explicit resource can replace. |
| `outlines`              | Registers named semantic outline definitions.                                                                              |
| `examples`              | Registers verified, projected or interactive examples.                                                                     |
| `packageIncludes`       | Pins installed package documents that this project may include.                                                            |
| `modules`               | Mounts workspace or installed documentation under this project.                                                            |
| `module`                | Defines the project module's imports and exports.                                                                          |
| `entities`              | Contributes independent facts to the semantic index.                                                                       |
| `relations`             | Contributes typed links between semantic entities.                                                                         |
| `pages`                 | Adds explicitly supplied page inputs.                                                                                      |
| `pageDiscovery`         | Customizes which filesystem inputs become logical pages.                                                                   |
| `pageDiscovery.include` | Selects project-relative files to consider.                                                                                |
| `pageDiscovery.exclude` | Filters out files that otherwise match discovery.                                                                          |
| `pageDiscovery.map`     | Maps an input file to a logical path or omits it by returning `undefined`.                                                 |
| `components`            | Adds named components with public props and a portable projection.                                                         |
| `frontmatter`           | Validates metadata with one schema or chooses a schema for the current document.                                           |
| `metadataSchemas`       | Registers named metadata schemas for a directory or page to select.                                                        |
| `contracts`             | Sets built-in and project rule severities and exceptions.                                                                  |
| `contractRules`         | Adds deterministic rules that run against compiled documentation.                                                          |
| `scopes`                | Applies dimension declarations to exact logical document scopes.                                                           |
| `dimensions`            | Declares shared dimension policies or orders the dimension values in edition URLs.                                         |
| `editions`              | Chooses default editions, locale availability, fallbacks and version entry pages.                                          |
| `urls`                  | Selects how edition routes are formed and which compatibility routes are published.                                        |
| `redirects`             | Maps specific moved URLs to their canonical target.                                                                        |

### Defaults worth checking

- With no `publication` setting, the publisher writes web, Markdown, semantic and search targets. An explicit list still retains Markdown and semantic output. Adding `web` also adds search. Open the publication's projection catalog to confirm what a portable build carries.
- The default title is `Documentation`. An explicit title must contain non-whitespace text and is trimmed. Leaving `site.url` unset keeps routes relative to the publication and omits deployment-only absolute metadata such as the sitemap.
- The search projection excludes fenced code by default. Set `site.searchCode` to `"include"` if readers search for complete commands or code tokens in your project. It does not remove code from the Markdown or HTML.
- Legacy origin-wide Context keys are read only with `site.migrateLegacyContext: true`. Use it on a dedicated origin and set a stable `site.persistenceId` if the site moves between path prefixes.
- The default edition URL layout names each axis and its value, such as `/guide/version/v2/install/`. `urls.omitDefaults` and `urls.redirectPairs` are opt-in. The first needs a default locale or version. The second needs `urls.editions: "values"`.
- When `site.navigation.sidebar` is omitted the default Site widget scopes the sidebar to the active section where applicable. Set `"all"` explicitly when every section should be shown together. `"auto"` enables the windowed policy for a large navigation tree.

### Presentation and delivery

| Field                     | What it controls                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `site`                    | Groups publication settings for a web host.                                                                        |
| `site.title`              | Supplies the site title. Its default is `Documentation`.                                                           |
| `site.url`                | Sets the absolute public URL and optional mount prefix.                                                            |
| `site.agent`              | Publishes the [public agent interface](/site/deploy/#publish-an-agent-interface) when set to `true`.               |
| `site.githubUrl`          | Sets the HTTPS GitHub repository URL for the default theme header, independently of page edit links.               |
| `site.editUrl`            | Builds the edit link by substituting the project-relative `{path}`.                                                |
| `site.image`              | Supplies a legacy site-wide social image. New projects can define metadata or place the asset at `content/og.png`. |
| `site.context`            | Publishes the context policy for browser readers.                                                                  |
| `site.vite`               | Configures Site plugins, the dev proxy and phase-specific [Vite options](/framework/vite/).                        |
| `site.persistenceId`      | Sets the stable project identity used for preferences. The project package name is the fallback.                   |
| `site.theme`              | Selects the theme and its presentation settings.                                                                   |
| `site.motion`             | Sets the default [document motion policy](/site/appearance/#configure-document-motion).                            |
| `site.labels`             | Overrides built-in or discovered interface labels programmatically.                                                |
| `site.searchCode`         | Includes code in, or excludes it from, the search projection.                                                      |
| `site.outline`            | Sets the publication's default outline view.                                                                       |
| `site.navigation`         | Sets navigation presentation for the published site.                                                               |
| `site.navigation.views`   | Registers a named view explicitly. Use `*.navigation.ts` for file discovery.                                       |
| `site.navigation.sidebar` | Selects `all`, `section`, `window` or `auto` sidebar behavior.                                                     |
| `site.navigation.titles`  | Assigns display titles to navigation scopes.                                                                       |
| `site.access`             | Assigns the site's access rule. Pages and assets can also define rules.                                            |
| `site.auth`               | Supplies authentication routes for the host's configured access flow.                                              |
| `site.auth.login`         | Links or redirects the visitor to the sign-in route.                                                               |
| `site.auth.denied`        | Selects the access denied destination.                                                                             |
| `site.auth.upgrade`       | Provides a destination for acquiring additional access.                                                            |
| `site.auth.logout`        | Supplies the host sign-out link.                                                                                   |
| `site.auth.routes`        | Marks host-owned authentication routes so the docs server can recognize them.                                      |
