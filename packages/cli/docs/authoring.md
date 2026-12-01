# Authoring

Use Markdown for prose, code and links. Write a collection when several pages share the same sections.

## Write a callout in MDX

Wrap the message in a `<Callout>` element in an MDX page. Its optional `title` names the note above the message.

> Keep section IDs stable when editing titles or translating an edition.

## Use your own components

Declare a component in `docs.config.ts` with `defineComponent`, then use it in any MDX page without an import. Its `markdown` function is required. It returns the Markdown that published Markdown, search, `llms-full.txt` and agents read in place of the element, and it is what the page shows first.

```ts title="docs.config.ts"
import { defineComponent, defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  components: [
    defineComponent({
      name: "Since",
      props: { version: { type: "string", required: true } },
      markdown: ({ props }) => `*Since ${props.version}*`,
    }),
    defineComponent({
      name: "Counter",
      props: { label: { type: "string", required: true }, start: { type: "number" } },
      markdown: ({ props, children }) => `${children}\n\n${props.label}: ${props.start ?? 0}.`,
      web: "site/counter.tsx",
    }),
  ],
})
```

```mdx title="content/pages/guide/retries.mdx"
## Retry window <Since version="0.4" />

<Counter label="Retries" start={3}>
Each click counts one **retry**.
</Counter>
```

Props are literals: a string, a bare attribute for `true`, or a number, boolean, `null` or JSON value in braces. Each prop declares a `type` (`string`, `number`, `boolean` or `json`) and can be `required` or limited to `values`. Expressions, spreads and undeclared props fail the build with `DOCS_COMPONENT_PROPS` and the line, so pages never run code. Children compile first, so built-in and project components nest, and `markdown` receives them as Markdown. A component used inside a line, like `<Since>` in the heading above, must project to one line of text.

On the web, the projection sits in an element marked `data-docs-component="Since"` that CSS can style. With `web`, the site loads that Solid module when the element nears the viewport and mounts its default export with the props and the compiled children, replacing the projection. Readers without JavaScript keep the projection. Set `framework: "react"` to write the module in React instead: the site compiles it, and the local modules it imports, with React's JSX runtime, and mounts it with `react-dom` from your project's dependencies, so install `react` and `react-dom` there. Its children arrive as one element holding the compiled children. Set `framework: "vue"` for a `.vue` single-file component, which receives the children as its default slot, or `framework: "svelte"` for a Svelte 5 `.svelte` component, which receives them as the `children` snippet (`{@render children?.()}`). Install `vue` and `@vitejs/plugin-vue`, or `svelte` and `@sveltejs/vite-plugin-svelte`, in your project; the build names the missing packages otherwise, and does not read `svelte.config.js`. Components of every framework can share a page, and a site ships a framework's code only when it uses a component of that framework. Pages that use an interactive component record an `info` projection loss for Markdown, as interactive examples do. Editing a component's `markdown` function recompiles the pages that use it, including in `docs dev`.

## Add a page

Every Markdown or MDX file under `content/pages` is a page; nothing is registered by hand. The folder is the page's section and the file name its ID, so `content/pages/guide/deploy.md` is published at `/guide/deploy/`. The first `#` heading is the title.

```md title="content/pages/guide/deploy.md"
---
description: Publish the built site to a static host.
order: 2
---

# Deploy

Serve the files in `dist/site`.
```

Frontmatter is optional YAML. Docs SDK reads `description`, `order`, `title` (instead of the heading), `id` (instead of the file name), `slug` (instead of the file name in the URL), `dimensions`, `translatedFrom` and `references`. Any other field, such as `tags: [deploy, hosting]`, is kept as it is in the page's `meta` for themes, plugins and agents; `docs check` warns when one looks like a misspelling, such as `descripton`.

`references` pins the entities a page explains to the revision it was written against, which `docs entity` shows. When one of them changes, `docs check` names the page and the revision to pin after review:

```yaml
references:
  - object: api:reference/getComponent
    revision: 3f9a…
```

A folder is ordered by its `_meta.json`, which can also name it in the navigation; pages it does not list follow by `order`, then title:

```json title="content/pages/guide/_meta.json"
{ "title": "Guides", "pages": ["overview", "deploy"] }
```

## Check frontmatter with a schema

Set `frontmatter` in `docs.config.ts` to a schema from any library that implements [Standard Schema](https://standardschema.dev), such as Zod, Valibot or ArkType. Every page's frontmatter must then match it, and `docs validate`, `docs check` and builds fail with `DOCS_PAGE_INVALID`, the field and its line otherwise. Pass a function to choose a schema per page from its `scope`, `id`, `dimensions` or `file`, or to return `undefined` and skip it.

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { z } from "zod"

const post = z.object({ author: z.string(), tags: z.array(z.string()).default([]) }).passthrough()

export default defineConfig({ frontmatter: page => page.scope === "blog" ? post : undefined })
```

The schema reads the whole frontmatter, so it can require `description` too. Docs SDK still reads its own fields (`title`, `description`, `order` and the rest) from the file. The other validated fields, with the schema's defaults and transforms, become the page's `meta`, which the manifest, themes and agents read. Keep unknown fields with `.passthrough()` (or your library's equivalent) unless the schema should drop them.

## Review a folder's navigation order

Run `docs nav preview '{"file":"content/pages/guide/_meta.json","pages":["overview","getting-started"]}'` to review the ordered source paths, including nested folders. Unlisted pages follow in their usual order. The preview reads the folder metadata and pages directly.

Pass the same file and page list to `docs nav apply` with the returned `snapshot` as `expectedSnapshot` and the returned `candidateRevision`. Apply checks both values under the source lock before writing the metadata. Repeating the request returns `already_current` when the local metadata already contains the reviewed bytes, even if later page edits prevent discovery. Rebuild to publish the new order.

## Shared structure

Define a template with section IDs and a function that supplies the content of each section. A collection owns the entries and their editions. Each entry can supply local section overrides.

See [Getting started](./getting-started.md) for the local build and command examples.

## Moved pages

When a page moves, keep its old URL working with a redirect in the project definition:

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({ redirects: [
  { from: "/guide/start/", to: "/guide/getting-started/" },
] })
```

Link checks use the published route table. A link may point at a same-page heading, a section, an edition alias, a declared redirect, the home page or a generated Markdown file. Encoded fragments such as `#d%C3%A9ployer` resolve to the corresponding Unicode heading.

When sharing a Core compiler cache with a custom link resolver, pass `linkRevision` in the compiler options. Change it when any input to the resolver changes. If the resolver reads mutable state without a revision, Core recomputes its links.

## Collapsible answers

In the web edition, link directly to an answer using its ID, such as [the Markdown answer](./authoring.md#markdown-answer).

* **How do I keep only one answer open?**

  Set the group type to `single`. Opening a second answer closes the first.

* **What will a Markdown reader see?**

  The Markdown edition contains every question and answer in reading order.

## Preview a component property edit

Run `docs mdx content/pages/guide/authoring.mdx` to read the current source revision and locate a Callout. Pass an edit with the returned element offset and revision to preview the candidate Markdown and HTML.

To list only editable elements without rendering, use `docs mdx-inspect '{"file":"content/pages/guide/authoring.mdx","limit":20}'` or MCP's `content_mdx_inspect`. For the next batch, send the returned `nextOffset` as `offset` and the returned `revision` as `expectedRevision`.

```ts
const edit = {
  type: "mdx.attribute", component: "Callout", offset: element.offset,
  name: "title", expected: null, value: "Translation review",
} as const
const result = await execute(root, {
  operation: "content.mdx.preview", input: { file, edit, expectedRevision: inspected.revision },
}, ["read"], false)
```

To write a local page, pass the same file, edit and expected revision plus the preview’s `candidateRevision` to `docs mdx-apply '<request-json>'` or MCP’s `content_mdx_apply`. Apply checks the page revision and recomputes the reviewed output. A byte-identical retry returns `already_current`. An upstream-owned page must be edited in its source repository. Run `docs build` to publish the change.

A content-store host can apply the same patch to an edit session and commit against its base revision. The edit preserves the surrounding source and existing quote style. Use a null value to remove a literal property.

When an SDK host reads or edits a complete page, pass `{ page: true, file }` to `editableMdxElements` and `editMdxAttribute` from `@docs-sdk-dev/core/edit`. Element offsets refer to the original page, including its frontmatter.

## Read a built page

* **Markdown**

  Open the generated Markdown file in a text editor.

* **HTML**

  ### Browser preview

  Open the published route in a browser.

## Group command examples

A `<CodeGroup>` displays one labelled panel per code block. The panel reads its label from the fence title or language. Give each panel a distinct label. Both commands are also available in the published Markdown.

* **npm**

  ```sh title="npm"
  npm create docs-sdk@0.3.0 my-docs
  ```

* **Bun**

  ```sh title="Bun"
  bunx create-docs-sdk@0.3.0 my-docs
  ```

## Show package installation commands

Use `<PackageInstall packages="@docs-sdk-dev/core" />` to show the npm, pnpm, Yarn and Bun commands for the same dependencies. Selecting a manager updates every package installation block and adds `?pm=pnpm` (or the selected manager) to the address. Share that URL to reproduce the commands. Separate registry names with spaces. A name may include a scope, version or tag. Use CodeGroup to supply custom commands, flags or version ranges.

* **npm**

  ```sh title="npm"
  npm install @docs-sdk-dev/core
  ```

* **pnpm**

  ```sh title="pnpm"
  pnpm add @docs-sdk-dev/core
  ```

* **Yarn**

  ```sh title="Yarn"
  yarn add @docs-sdk-dev/core
  ```

* **Bun**

  ```sh title="Bun"
  bun add @docs-sdk-dev/core
  ```

## Write a changelog

Place each release inside `<Changelog>` in the order readers should see it. Give each `<Release>` a version label and a calendar date in `YYYY-MM-DD` format. For example, a map application might publish this entry.

* **Map 1.2** — *2026-02-16*

  * Added offline walking directions.
  * Preserved saved routes when updating the map.

## Reuse projections during authoring

The development server keeps the most recently used Markdown projections in memory. Editing a paragraph recompiles its fragment. Changing the table of page routes also invalidates relative-link decisions. Each successful build event reports the numbers of reused and compiled projections.

An embedded host can pass the same bounded cache to successive compilers.

```ts
import { createCompiler, createProjectionCache } from "@docs-sdk-dev/core"

const projections = createProjectionCache(1024)
const compiler = createCompiler(read, projections, resolveLink, { linkRevision })
```

A generated collection can also reuse its documents between development builds. For example, the sample site reads its API operations from one file.

```ts
const spec = "content/api/components.openapi.json"
const api = apiReference({ id: "api", scope: "reference", spec }, read)
return [{ ...api, cache: { revision: "1", inputs: [spec] } }]
```

Use this option for a deterministic collection. Load its source files through the supplied reader during compilation and list every path it reads, including external schema files and Markdown fragments. An undeclared read fails with the source path. Include any other configuration that influences the result in the revision. Collections that depend on live application state can omit the cache declaration and compile on every build.

The development server checks the input revisions, project code, shared template configuration, provider entities and link routes before reuse. It still checks the assembled site for duplicate routes and broken links. The build event reports how many opted-in collections were reused and compiled.

## Add an audio or video recording

Use `<Audio>` or `<Video>` on its own line with literal `src` and `title` values. For a file served with the site, put it under `public/` and use its site path. You can also give an absolute HTTP or HTTPS URL. To link a text alternative, supply both `transcript` and `transcriptTitle`.

```mdx
<Audio src="/media/field.wav" title="Field sounds" transcript="/media/field.txt" transcriptTitle="Read the transcript" />
```

The published HTML has a native player and file links. Markdown readers get the file and transcript links. The build checks local recording files and prefixes their URLs when the site is mounted under a path.

## Display a formula

Use a `math` fence for a display equation. The static site renders MathML at build time. A Markdown reader receives the TeX source.

```math
\frac{a}{b} = a \times b^{-1}
```

An expression KaTeX cannot parse is displayed as its original code block.

## Draw a diagram

Install `mermaid@12.4.0` in the site project to render Mermaid fences. Only pages with a diagram load its local renderer. Readers can expand the original source below the diagram. Markdown readers and browsers with JavaScript disabled see the source directly.

```mermaid
flowchart LR
  accTitle: From source to publication
  Source --> Draft --> Publication
```
