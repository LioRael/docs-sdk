# Producer extraction and navigation hooks

A project capture owns one input reader and extraction queue. Legacy ContentProvider declarations in `providers` and `sources` enter this queue together with native Source adapters. Distinct provider objects with conflicting IDs are rejected. Registering the same provider object through both configuration spellings runs it once.

A Source can reuse a registered provider’s verified facts through `context.readProvider(id)`. This returns a detached copy from the same capture. Collections using the same Source instance share extraction. The legacy provider retains its declared-input cache policy and validation of assets, diagnostics, facts and relations. Native record caches validate observed reads, missing paths, globs and declaration lookups. A Source that joins provider results runs again in a new capture since per-run providers can change without any declared file edit. The shared queue handles in-flight work and cache restore. Durable stores retain the evidence and invalidation rules specific to each output format.

Run `docs sources inspect` to see provider and native Source inputs in one report. A join lists its provider IDs and the source revisions they read. Publication provider receipts keep their established format. [Compatibility and invalidation tests](../tests/source-cache.test.ts) · [Installed project and receipt tests](../tests/source-composition.test.ts)

## Navigation

An extension can transform authored navigation before the public navigation tree is compiled. Extension dependencies run first. Independent extensions follow registration order. A hook receives a detached copy of the current tree, the view name and edition dimensions, and returns navigation definitions. Duplicate placements, invalid targets and failed callbacks identify the responsible extension. The publication contains the final tree and the ordered extension descriptors; Reader never calls the producer hook.

```ts
import { nav } from "@docs-sdk-dev/core"
import { defineExtension } from "@docs-sdk-dev/core/extensions"

export const support = defineExtension({
  id: "support", version: "1",
  navigation: { transform(tree, { view }) {
    return view === "sidebar" ? [...tree, nav.link("Support", "https://example.org/support")] : tree
  } },
})
```

These are trusted project transformations. The hook receives data and has no injected file, network or write capability. Config modules have the same trust boundary as other producer extensions. The no-JavaScript Site and the independent Reader consume the same navigation revision. [Publication and ordering tests](../tests/navigation-views.test.ts)
