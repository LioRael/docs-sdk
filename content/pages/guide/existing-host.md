---
description: "Read host-owned MDX, check provider facts against local pages, and migrate a structured draft."
---

# Add Docs SDK to an existing content host

Your application can keep its loader, routes and editing interface. These recipes use the content and reader package entries directly.

## Read an existing MDX page

`parseContentMdx` accepts the source string and an optional map from host component names to built-in static projections. The returned ranges identify top-level blocks in that exact string. Use the returned `losses` when explaining how interactive content appears in a text view.

```ts
import { parseContentMdx, projectContent } from "@docs-sdk-dev/core/content"

const source = '<SupportNote title="Renewal">\n\nKeep the **receipt**.\n\n</SupportNote>'
const parsed = parseContentMdx(source, {
  file: "support/licensing.mdx",
  aliases: new Map([["SupportNote", "Callout"]]),
})
const help = projectContent(parsed.content)
```

## Audit a host’s documentation coverage

Pass the provider’s expected entity IDs and the pages your host serves for this audience and edition. Each page supplies its own route and references. The same audit works with an in-memory semantic reader or a published shard loader.

```ts
import { auditReferenceCoverage } from "@docs-sdk-dev/core/reader"

const report = await auditReferenceCoverage(reader, ["api:catalog/listComponents"], [
  { route: "/handbook/catalogue", references: [{ object: "api:catalog/listComponents" }] },
], { locale: "en" })
```

A resolved subject with no citing page is missing from the documentation. A documented subject lists each citing route. A pin identifies the reviewed revision and becomes stale when the entity revision changes. An unpinned citation can point readers to a page but supplies no review revision. Missing source entities and ambiguous or unsupported editions keep their own resolution status.

## Migrate custom blocks in a draft

Read the draft and keep its revision. For structured content, pass its tree and your map of block schemas to `upgradeContentBlocks` from `@docs-sdk-dev/core/content`. Review the returned candidate, then call `store.commit(id, revision, { format: "blocks", content: candidate })`. The upgrade visits slot defaults and nested include overrides. To upgrade the authority behind an include, read and commit that fragment separately using its own revision.

## Render a custom block without its extension

A native custom block can carry a nonempty `fallbackText` alongside its name, version and attributes. A host that registers the projection sees the semantic result. A text-only host can call `composeView` with its own selection of extensions and pass the resulting content directly to `projectContent`. When the projection is missing, readers see the author's literal text and both targets report a source-attributed warning. A missing extension with no text alternative still raises a diagnostic. If a registered projection fails validation, the host receives that error.

Generated Site sections can forward `view.content.losses` alongside their Markdown so the published artifact and projection-completeness check retain the warning.
