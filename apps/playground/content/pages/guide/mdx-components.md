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

## Include a document or a published export

Use a standalone element to include the selected edition of a local document. A section ID limits the content to that section. Nested includes follow the same edition and report cycles.

```mdx
<Include ref="guide/getting-started" section="body" />
```

To embed an installed package's documentation, declare its exact software version and inventory digest in the consuming project's configuration. Use the receipt from the package's documentation publisher. Embedded and installed sidecar publications both work offline. A published link to a relative resource needs the upstream documentation site's URL.

```ts
export default {
  packageIncludes: {
    "@acme/ui": {
      version: "2.1.0",
      inventoryRevision: "<64-character SHA-256 from the release>",
      siteUrl: "https://docs.example.org/ui/",
    },
  },
}
```

```mdx
<Include package="@acme/ui" export="installation" />
```

The build reads Markdown from the named public export, verifies its bytes, and records the upstream entity, selected edition, software version and inventory digest. An unavailable edition, unknown export or mismatched pin stops the build. A remote package declaration cannot authorize a network request.

## Read a fact in prose

Use a typed entity ID to name a fact and a dotted selector to read a scalar field. Values appear as literal text. Each read records a semantic dependency. An optional `factRevision` pins the value to the reviewed revision.

```mdx
The default size is <Value ref="prop:components/button#size" select="default" />.
See <Reference entity="component:components/button" />.
```

When a component name identifies one applicable public component, `<Value ref="Button.props.size.default" />` selects the same field. A missing field or ambiguous name produces a diagnostic.

### Bind an installed package fact

In `docs.config.ts`, add `facts: ["button-size"]` to the package's existing `packageIncludes` declaration alongside its exact software version and inventory revision. The name must be a public entity export of that publication. If it exports `prop:controls/button#size`, use the same entity ID and field selector in both authoring formats.

```mdx
The default size is <Value ref="prop:controls/button#size" select="default" />.
```

```json
{ "blockId": "size", "type": "reference", "target": "prop:controls/button#size", "select": "default" }
```

Both forms record the upstream package, inventory revision, entity, edition and provenance. An optional `factRevision` pins the individual fact. A version mismatch, an unlisted fact or a conflicting identity fails the build.

## Use references in a template

A named template section can return the same document or fact shown in MDX. The compiler discovers collection entries before rendering sections, so an include can target a collection declared later in the configuration.

```ts
import { defineTemplate, doc, entity, include, packageDoc, reference } from "@docs-sdk-dev/core/authoring"

export default defineTemplate({
  id: "installation",
  source: "content/templates/installation.template.ts",
  sections: {
    setup: () => include(doc("guide/getting-started", { section: "body" })),
    upstream: () => include(packageDoc("controls", "installation")),
    size: () => reference(entity("prop:controls/button#size"), { select: "type" }),
  },
})
```

Local includes follow the consuming edition and its authored replacement. Package includes require a configured publication pin. To read an upstream fact, also list its public export in the package's `facts` setting. Published sections carry the source evidence of each resolved reference. A missing target, stale fact pin or document include cycle fails the build.

## Registered computation arguments

Register a deterministic function under `values.computed` in the project configuration. Authors can call it with JSON arguments. Its second argument, `read`, resolves nested registered references and records their dependencies.

```ts
import { value, valueToken, type ValueProvider } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/cli/config"

const computed: Record<string, ValueProvider> = {
  double: ({ args }) => ({ value: Number(args) * 2 }),
  latency: ({ args }, read) => {
    if (!args || typeof args !== "object" || Array.isArray(args) || typeof args.count !== "number" || typeof args.unit !== "string")
      throw new Error("Expected a numeric count and a unit")
    return { value: String(read(value.compute("double", args.count))) + args.unit }
  },
}
const reference = value.compute("latency", { count: 2, unit: "ms" })
const markdown = valueToken(reference)
export default defineConfig({ values: { computed } })
```

In Markdown, `{{compute(double,2)}}` renders `4`. Use `valueToken` to serialize arbitrary arguments and punctuation for Markdown or a URL. Existing argument-free references such as `{{compute.version}}` still resolve.

```mdx
<Value ref="compute.latency" args='{"count":2,"unit":"ms"}' />
<Badge label={ref("compute.latency", {"count":2,"unit":"ms"})} />
```

The equivalent native block is `{"type":"value","ref":{"kind":"compute","key":"latency","args":{"count":2,"unit":"ms"}}}`. Publishable references carry data, so the registered ID, arguments and nested read digests are visible in the published section's semantic receipt. A new host that re-evaluates references supplies its own registered computations. A pinned Reader can read the published result directly.
