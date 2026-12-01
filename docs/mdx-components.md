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

<Counter start={3}>
Click to count retries.
</Counter>
```

- **Names** are capitalized and must not repeat a built-in component.
- **Props** are literals only: `"text"`, `{3}`, `{true}`, `{null}`, or JSON arrays and objects. A bare attribute is `true`. Expressions, spreads and variables are refused with `DOCS_COMPONENT_PROPS` and the line, because pages never run code. Each declared prop has a `type` (`string`, `number`, `boolean` or `json`) and may set `required` or `values` (allowed strings). Unknown props fail, so typos surface at build time.
- **Children** are compiled first, so built-in and project components nest. `markdown` receives them as Markdown text. An element used inside a line, such as `<Since>` in a heading, is inline: its projection must be a single paragraph's worth of text.
- **`markdown`** is required. It runs at build time as trusted project code and returns Markdown (not MDX). An empty result is allowed, for decoration.

## Output

| Target | What it holds |
| --- | --- |
| Published Markdown, search, `llms-full.txt`, Context | The projection, in place of the element. |
| Web HTML | The projection, wrapped in `<div data-docs-component="Name" data-docs-props='…'>` (or `<span>` inline). This works without JavaScript, and CSS can style `[data-docs-component="Since"]`. |
| Web with `web` and `framework: "react"` | The same, mounted with `react-dom` from the project. The module and the local modules it imports compile with React's JSX runtime. React loads only on pages with a React component. |
| Web with `web` and `framework: "vue"` | The same, from a `.vue` single-file component compiled by `@vitejs/plugin-vue` and mounted with `createApp`, both from the project. The children are the default slot. |
| Web with `web` and `framework: "svelte"` | The same, from a `.svelte` component compiled by `@sveltejs/vite-plugin-svelte` (without reading `svelte.config.js`) and mounted with Svelte 5 `mount`, both from the project. The children are the `children` snippet. |
| Web with `web` | The same wrapper. On the client, the Site mounts the module's default export with the props, once the wrapper is near the viewport. The children's HTML is passed in as `children`. The projection is the fallback and the no-JS view. |

A component with a `web` module records an `info` projection loss for Markdown ("`<Counter>` is interactive on the web; Markdown shows its text projection"). This matches interactive examples, so `projection-complete` stays quiet but the reduction is visible.

Each framework accepts its own files for `web`: `.js`, `.jsx`, `.ts` or `.tsx` for Solid and React, `.vue` for Vue and `.svelte` for Svelte. The project load fails with `DOCS_PROJECT_INVALID` otherwise. The Site loads a framework's compiler plugin from the project only when a page uses a component of that framework, and fails with `DOCS_COMPONENT_INVALID` naming the packages to install when it is missing. A framework's runtime loads only on pages that use one of its components, so a site without Vue or Svelte components ships no Vue or Svelte code. Every island unmounts on soft navigation.

## Caching and impact

Component definitions are project code. Projection reuse in `docs dev` and page assembly include the project-code revision when a project declares components. Editing a `markdown` function therefore recompiles the pages that use it. The web build bundles component modules like examples, so editing one invalidates the web cache. The cache key also records the installed Vue or Svelte compiler plugin and framework, which run in Node outside the bundle. Semantic impact compares section text and therefore sees changed projections.

## Not in this change

- Server-rendering the island. The first paint is the projection, which is also the no-JS and agent view.
- Components for frameworks other than Solid, React, Vue and Svelte, and component props from TypeScript types. The descriptor can be generated later.
- Components in the Fumadocs migrator. `inspectMdx` accepts a registry, so `docs migrate` can report declared components as supported once the CLI passes it.
