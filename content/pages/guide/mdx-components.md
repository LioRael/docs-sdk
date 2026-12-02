---
description: "Declare MDX components with literal props and a required Markdown projection, and render them on the web with Solid, React, Vue or Svelte."
---

# Custom components

## Declare a component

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

## Props and children

Props are literals: a string, a bare attribute for `true`, or a number, boolean, `null` or JSON value in braces. Each prop declares a `type` (`string`, `number`, `boolean` or `json`) and can be `required` or limited to `values`. Expressions, spreads and undeclared props fail the build with `DOCS_COMPONENT_PROPS` and the line, so pages never run code. Children compile first, so built-in and project components nest, and `markdown` receives them as Markdown. A component used inside a line, like `<Since>` in the heading above, must project to one line of text.

## Render on the web

On the web, the projection sits in an element marked `data-docs-component="Since"` that CSS can style. With `web`, the site loads that Solid module when the element nears the viewport and mounts its default export with the props and the compiled children, replacing the projection. Readers without JavaScript keep the projection. Set `framework: "react"` to write the module in React instead: the site compiles it, and the local modules it imports, with React's JSX runtime, and mounts it with `react-dom` from your project's dependencies, so install `react` and `react-dom` there. Its children arrive as one element holding the compiled children. Set `framework: "vue"` for a `.vue` single-file component, which receives the children as its default slot, or `framework: "svelte"` for a Svelte 5 `.svelte` component, which receives them as the `children` snippet (`{@render children?.()}`). Install `vue` and `@vitejs/plugin-vue`, or `svelte` and `@sveltejs/vite-plugin-svelte`, in your project; the build names the missing packages otherwise, and does not read `svelte.config.js`. Components of every framework can share a page, and a site ships a framework's code only when it uses a component of that framework. Pages that use an interactive component record an `info` projection loss for Markdown, as interactive examples do. Editing a component's `markdown` function recompiles the pages that use it, including in `docs dev`.
