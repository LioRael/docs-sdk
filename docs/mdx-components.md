# Project MDX components

**Status:** implemented in this change. **Problem:** MDX pages accept 19 built-in components. Any other element fails with `DOCS_PROJECTION_MISSING`, so a team cannot write `<Since version="0.4" />` or embed its own interactive widget. Fumadocs accepts any React component. Its Markdown output for agents (`asMarkdown()`, since 16.17) is optional, and a component without it loses its content silently.

**Decision:** A project declares a component once, with literal props and a required Markdown projection. Every target reads that projection: published Markdown, search, `llms-full.txt`, Context, and the Site's first paint. A component may also name a web module written with Solid, React, Vue or Svelte. The Site then mounts that module in place of the projection, as an island. Writers get the component they want, and agents never lose its content.

## Authoring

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
      props: { start: { type: "number" } },
      markdown: ({ props, children }) => `${children}\n\nCounter starting at ${props.start ?? 0}.`,
      web: "site/counter.tsx",
    }),
  ],
})
```

```mdx
## Retry window <Since version="0.4" />

<Counter start={3}>Click to count retries.</Counter>
```

- **Names** are capitalized and must not repeat a built-in component.
- **Props** are literals only: `"text"`, `{3}`, `{true}`, `{null}`, or JSON arrays and objects. A bare attribute is `true`. Expressions, spreads and variables are refused with `DOCS_COMPONENT_PROPS` and the line, because pages never run code. Each declared prop has a `type` (`string`, `number`, `boolean` or `json`) and may set `required` or `values` (allowed strings). Unknown props fail, so typos surface at build time.
- **Children** are compiled first, so built-in and project components nest. `markdown` receives them as Markdown text. An element used inside a line, such as `<Since>` in a heading, is inline: its projection must be a single paragraph's worth of text.
- **`markdown`** is required. It runs at build time as trusted project code and returns Markdown (not MDX). An empty result is allowed, for decoration.

## Output

| Target                                               | What it holds                                                                                                                                                                                                                          |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Published Markdown, search, `llms-full.txt`, Context | The projection, in place of the element.                                                                                                                                                                                               |
| Web HTML                                             | The projection, wrapped in `<div data-docs-component="Name" data-docs-props='…'>` (or `<span>` inline). This works without JavaScript, and CSS can style `[data-docs-component="Since"]`.                                              |
| Web with `web` and `framework: "react"`              | The same, mounted with `react-dom` from the project. The module and the local modules it imports compile with React's JSX runtime. React loads only on pages with a React component.                                                   |
| Web with `web` and `framework: "vue"`                | The same, from a `.vue` single-file component compiled by `@vitejs/plugin-vue` and mounted with `createApp`, both from the project. The children are the default slot.                                                                 |
| Web with `web` and `framework: "svelte"`             | The same, from a `.svelte` component compiled by `@sveltejs/vite-plugin-svelte` (without reading `svelte.config.js`) and mounted with Svelte 5 `mount`, both from the project. The children are the `children` snippet.                |
| Web with `web`                                       | The same wrapper. On the client, the Site mounts the module's default export with the props, once the wrapper is near the viewport. The children's HTML is passed in as `children`. The projection is the fallback and the no-JS view. |

A component with a `web` module records an `info` projection loss for Markdown ("`<Counter>` is interactive on the web; Markdown shows its text projection"). This matches interactive examples, so `projection-complete` stays quiet but the reduction is visible.

Each framework accepts its own files for `web`: `.js`, `.jsx`, `.ts` or `.tsx` for Solid and React, `.vue` for Vue and `.svelte` for Svelte. The project load fails with `DOCS_PROJECT_INVALID` otherwise. The Site loads a framework's compiler plugin from the project only when a page uses a component of that framework, and fails with `DOCS_COMPONENT_INVALID` naming the packages to install when it is missing. A framework's runtime loads only on pages that use one of its components, so a site without Vue or Svelte components ships no Vue or Svelte code. Every island unmounts on soft navigation.

## Caching and impact

Component definitions are project code. Projection reuse in `docs dev` and page assembly include the project-code revision when a project declares components. Editing a `markdown` function therefore recompiles the pages that use it. The web build bundles component modules like examples, so editing one invalidates the web cache. The cache key also records the installed Vue or Svelte compiler plugin and framework, which run in Node outside the bundle. Semantic impact compares section text and therefore sees changed projections.

## Not in this change

- Server-rendering the island. The first paint is the projection, which is also the no-JS and agent view.
- Components for frameworks other than Solid, React, Vue and Svelte, and component props from TypeScript types. The descriptor can be generated later.
- Components in the Fumadocs migrator. `inspectMdx` accepts a registry, so `docs migrate` can report declared components as supported once the CLI passes it.

## Portable content extensions

Import a trusted extension once in `docs.config.ts` and add it to `extensions`. The compiler uses its registered MDX names, native block schemas, source providers, templates and contracts. A pinned Reader sees the extension descriptors in the manifest and reads published content without installing the producer package.

```ts
import { schema } from "@docs-sdk-dev/core"
import {
  content,
  createRegistry,
  defineContentType,
  defineExtension,
} from "@docs-sdk-dev/core/extensions"

const measurement = defineContentType({
  id: "lab/measurement",
  name: "measurement",
  kind: "block",
  version: 1,
  schema: schema.object({ label: schema.string() }),
  fallback: (data) => data.label,
  project: (data) => [content.paragraph(data.label)],
  mdx: "Measurement",
})
const lab = defineExtension({ id: "lab", version: "1.0.0", contentTypes: [measurement] })
const registry = createRegistry({ extensions: [lab] })
const body = registry.content.group([registry.content.measurement({ label: "Amber" })])
```

A template section can return `body` directly. Use `<Measurement label="Amber" />` in MDX or serialize the builder's portable nodes into the `blocks` of a native document. A `container` content type receives its resolved children. An `inline` type wraps annotated children in a link, emphasis, strong or strikethrough. Versioned native attributes can migrate through explicit steps in the definition's `migrations` map. Schemas use Standard Schema with synchronous validation for build-time projections. Keep their input and output portable JSON. A custom block includes a text alternative for readers composing its source tree without a registered projector.

Use `projection.semantic({ props, children })` to define an MDX component directly from portable blocks. Returning child blocks preserves their projected markup and nested islands. Use `projection.markdown` for an explicit string projection, or `decorative: true` to forward all children. The original `markdown` callback remains supported. Choose one authoritative projection per component.

Extensions can compose imported definitions with `extends` and declare exact dependency versions in `requires`. Content IDs are namespaced and their builder names are unique in a registry. Semantic entity IDs retain the existing lowercase type and path form. Custom relations use a namespaced ID, declared endpoint types, edition policy and an explicit impact policy. A compatible-edition relation may propagate impact to its dependants. Explicit cross-edition relations remain informational. Source and target must exist and have compatible editions.

Declare named block slots with `slots: ["Footer"]` and author them as direct children such as `<Panel.Footer>…</Panel.Footer>`. The semantic callback receives ordinary `children` plus `slots.Footer`. Absent slots are empty, and unknown or repeated slots produce a located diagnostic. Forwarding the original blocks retains nested islands and source positions.

A registered entity builder stores validated JSON input with its schema version. A typed registry read migrates a copy through the definition’s `migrations` and returns the validator’s output. This lets a new host read earlier facts while independent Readers retain the exact published data. Unversioned facts use schema version 1. Use `registry.context({ ... })` to validate registered dimension values and apply their defaults.

A project component with a Web module can declare `activation` as `visible` (default), `idle`, `eager`, `interaction` or `static`. Interaction activation renders a keyboard-accessible button and transfers focus into the mounted component. Static activation publishes the declared projection with no browser module. The other policies load the registered module on the indicated trigger. An unavailable module leaves the fallback readable. When composing a server theme renderer around an island, call `renderDefault()` to retain its activation wrapper, literal props and child slot.

Published type descriptors include their JSON wire schema. For third-party Standard Schema validators, use `portableSchema(validator, inputJsonSchema, outputJsonSchema?)` so independent consumers can inspect the input and any transformed output.

## Referencing a registered example

Register reusable examples in `docs.config.ts`. The Markdown is the readable fallback for every output. A named module export supplies the interactive preview.

```ts
import { defineExample, source } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"

const counter = defineExample({
  id: "counter",
  source: source.module("site/counters.tsx", { export: "Counter" }),
  execution: { framework: "react" },
  markdown: "The counter starts at zero. Each press adds one.",
})

export default defineConfig({ examples: [counter] })
```

Use `<Example ref="counter" />` on its own line in MDX or return `counter` from a template section. Solid, React, Vue and Svelte examples retain their declared export. An optional `context: { packageManager: "bun" }` restricts the interactive preview to that reading choice. Switching away disposes it and keeps the Markdown readable.

Site generates a first frame for compatible Solid and React examples from the same module, named export, and initial controls used in the browser. The browser mounts the interactive example when its JavaScript is ready. The first frame can read the published Context within the example’s grant. Examples that depend on browser-only state keep their portable fallback when server rendering fails. Use `execution: { framework: "solid", serverPreview: false }` for modules that must run only in the browser. Existing theme preview overrides still take precedence.
