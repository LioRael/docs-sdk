---
dimensions: { locale: en }
description: "Declare context keys, isolate preview state, and select editions or resource variants with explicit grants."
---

# Bind context and select dimensions

An edition dimension selects published content such as a locale or version. A preference changes a reader's choice inside an experience, such as which framework appears in a code example. Context supplies values to templates, variants and interactive bindings. Declare publishable string selections explicitly when they also need to become dimensions.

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

Save this declaration as `content/contexts/runtime.context.ts`. A `<Tabs context="runtime">` with child values `node` and `bun` can then read and update the choice. Use `content.tabs({ bind: runtime, items })` for structured content. A Markdown projection should carry the labeled instructions for both choices.

See [Persist Context and Dimension choices](/sdk/persistence/) to share one reading preference between controls and recover it in a later visit.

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

Use the [edition workflow](/site/editions/) for independently published files. At read time, examine the resolution result and apply the publication's fallback policy. Keep a deep link and its fragment when changing a reading preference on a document that still exposes the same section.
