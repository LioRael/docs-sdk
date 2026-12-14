---
dimensions: { locale: en }
description: "Declare context keys, isolate preview state, and select editions or resource variants with explicit grants."
---

# Bind context and select dimensions

An edition dimension selects published content such as a locale or version. A preference changes a reader's choice inside an experience, such as which framework appears in a code example. Context supplies values to templates, variants and interactive bindings. Declare publishable string selections explicitly when they also need to become dimensions.

Use the [bound Tabs recipe](#bound-runtime-tabs) to declare `runtime` and grant access. A `<Tabs context="runtime">` with child values `node` and `bun` can then read and update the choice. Use `content.tabs({ bind: runtime, items })` for structured content. For bound tabs, each Markdown file contains the panel selected at build time. A browser-only change does not rewrite that file. For a shareable task, bind a document preference to the key and use it in a [content condition](#select-content-with-a-reading-preference). Site publishes matching Markdown for each selection, as in [Quick Start](/get-started/quick-start/).

See [Persist Context and Dimension choices](/sdk/persistence/) to share one reading preference between controls and recover it in a later visit.

For a finite reading choice, define the values once in the project, scope, or document Dimension declaration. Use `kind: "preference"` and `contextKey: "runtime"` when the Dimension binds to an existing Context capability. The bound Dimension supplies the available values and default.

## Bind Node/Bun Tabs to one reading preference [#bound-runtime-tabs]

Save the following Context declaration as `content/contexts/runtime.context.ts`. Grant Tabs read and write access to the same key.

```ts title="runtime.context.ts"
import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"

export const runtime = defineContextKey({
  id: "runtime",
  values: ["node", "bun"],
  default: "node",
  writable: true,
})

export default defineContext({
  keys: [runtime],
  grants: { Tabs: { read: [runtime.id], write: [runtime.id] } },
})
```

A Tab uses `value` for the Context value and optionally `title` for its display text; it does not accept `label`.

```mdx title="content/pages/runtime.mdx"
<Tabs context="runtime">
<Tab value="node" title="Node.js">

Run this example with Node.js.

</Tab>
<Tab value="bun" title="Bun">

Run this example with Bun.

</Tab>
</Tabs>
```

In the Site configuration, bind a preference Dimension to the same key, with matching values and default. The browser updates the reading choice, not the published Markdown file.

```ts title="bound-tabs/docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: {
    runtime: {
      kind: "preference",
      contextKey: "runtime",
      values: ["node", "bun"],
      default: "node",
    },
  },
})
```

## Activate dimensions and resolve their choices

Declare the dependency where you define the Dimension. For example, a reference manual can offer rendering modes only for runtimes that support them.

```ts title="docs.config.ts"
import { all, any, defineDimensions, match, not } from "@docs-sdk-dev/core"

const dimensions = defineDimensions({
  product: { kind: "preference", values: ["manual", "support"], default: "manual" },
  runtime: {
    kind: "preference",
    values: ["node", "bun", "edge"],
    when: { product: "manual" },
    persistence: "local",
  },
  rendering: {
    kind: "preference",
    values: ["static", { id: "streaming", when: { runtime: ["node", "bun"] } }],
    when: all({ product: "manual" }, not({ runtime: "edge" })),
    defaults: [{ when: { runtime: "bun" }, value: "streaming" }],
    default: "static",
  },
})

const showDeployment = any(
  match({ product: "support" }),
  match({ product: "manual", rendering: "streaming" }),
)

export { dimensions, showDeployment }
```

Fields in a match must all agree. An array accepts any listed value. A literal value or array requires an effective value, while `null` matches an absent one. `not({ runtime: "edge" })` is true when runtime is absent, so pair it with a positive condition when runtime must be present. `all()` is true and `any()` is false. These expressions are JSON data and survive publication.

A valid URL or other explicit selection takes precedence over a valid remembered value. Ordered `defaults` rules use the first matching, available choice. The resolver then tries `default` and the first available choice for a reading preference. An inactive Dimension contributes no value, and an active Dimension with zero available choices also contributes no value. Neither case overwrites saved intent. See [how preferences are restored](/sdk/persistence/).

### Declare a document-local dependency

Declare `dimensionDefinitions` in a document's frontmatter or generated entry. Sibling choices on the same document can depend on each other in one direction. Folder definitions can also use inherited choices. A project Dimension can reference only project Dimensions.

```yaml
dimensionDefinitions:
  language:
    kind: preference
    values: [typescript, javascript]
    default: typescript
    when:
      runtime: [node, bun]
  diagnostics:
    kind: preference
    values: [brief, verbose]
    when:
      language: typescript
```

In navigation, pass a shared expression as `nav.link("Deployment", "/deploy/", { when: showDeployment })`. A build-time placement selector still determines which published edition supplies the link. An Extension declares the same `when` and `defaults` fields under `dimensions`. The project validates its references after collecting all declarations.

Use conditions for relevance and reading state. Apply [Access](/site/access/) to authorize delivery of private content and artifacts.

## Select content with a reading preference

Declare the dimension and its allowed values. Place general instructions outside the variant group. Use a local group when prose, code, or a resource changes with the selected value:

```mdx
<ContextContent>
<When runtime="node">

Use Node.js to open the local publication files.

</When>
<When runtime="bun">

Use Bun to open the local publication files.

</When>
</ContextContent>
```

A space-separated list matches any of its values. Conditions on different dimensions must all match. A `<When>` with no attributes supplies an explicit fallback for the group. An unmatched group without a fallback contributes no content. Put headings shared across selections outside the group so their anchors stay stable.

The selected blocks contribute to HTML, Markdown, the outline and retrieval. Use published document availability when the whole guide only applies to one value. Set `availability: { runtime: bun }` in the frontmatter and keep the logical document ID and route. Example registrations can use the same dimension in their `when` selectors so their executable module and displayed source are resolved together.

## Isolate a preview

Scope a store when a preview needs its own value. Lock the key when consumers must see a fixed framework. A bridge exposes only keys granted for that consumer. Batch updates when more than one value must change together, and dispose the scope when the preview unmounts.

```ts title="preview.ts"
import { createContextStore } from "@docs-sdk-dev/core/context"
import { runtime } from "./runtime.context.js"

const root = createContextStore([runtime])
const preview = root.scope({ values: { runtime: "bun" } })
const tabs = preview.bridge({ read: [runtime.id], write: [runtime.id] })
tabs.set(runtime, "node")
preview.dispose()
```

Use `defineDerivedContext` for values computed from declared dependencies. A read can fail for an undeclared key or dependency. A write can fail for a locked key, a missing grant or a value outside the declared choices. A failed batch leaves the previous values intact.

## Resolve the requested edition

Use the [edition workflow](/site/editions/) for separately published files. Set a derivation policy only on edition axes whose variants should follow a source. The resolver keeps the other context values when deriving the source for each axis. At read time, examine the resolution result and apply the publication's fallback policy. Keep a deep link and its fragment when changing a reading preference on a document that still exposes the same section.

## Derive reading choices from navigation

Use the stable placement IDs of an existing Navigation View as reading choices. For the [discovered products view](/site/navigation/#group-a-site-by-product), derive the product preference from the groups with the role `product`.

```ts
import { fromNavigation } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: {
    product: {
      kind: "preference",
      values: fromNavigation("products", { role: "product" }),
      default: "products/cloud",
      persistence: "local",
      url: false,
    },
  },
})
```

Use stable IDs on matching groups and their ancestors. The view declares the order and membership. A group that depends on a dimension or other context cannot supply a choice. Builds resolve and validate the allowed values before publishing. A no-longer-available saved value falls back to the current default. Authorized publications offer only placements visible to the request.

A derived dimension references a resource by kind and ID, with a selector specific to that resource. The Navigation adapter reads declared group IDs during the build and checks them against the published views. Additional resource kinds need both checks, including an authorized projection for request-time filtering. The Reader receives the resolved choices as strings.
