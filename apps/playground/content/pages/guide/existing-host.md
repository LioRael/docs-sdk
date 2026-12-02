---
description: "Read host-owned MDX, check provider facts against local pages, and migrate a structured draft."
---

# Add Docs SDK to an existing content host

Your application can keep its loader, routes and editing interface. These recipes use the content and reader package entries directly.

## Read an existing MDX page

`parseContentMdx` accepts the source string and an optional map from host component names to built-in static projections. Lists, quotations and footnotes can contain supported block components. The returned ranges identify top-level blocks in the original source. Each static component projection reports its authored name and line, including components nested inside another component. The Site manifest records these Markdown reductions per section. Each projected block carries its own loss records. When a host includes the block in a view or detaches it into a release, `projectContent` reports the original component, file and line. Omitting a block also omits its records.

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

## Attach a support article to an existing API fact

A catalog can supply relations while another provider owns the endpoint and an author owns the article. Return an empty entity list and a relation with its own source evidence.

```ts
return {
  entities: [],
  relations: [{
    source: "api:sessions/signIn", type: "references", target: "document:guide/help",
    context: { locale: "en" }, provenance: [{ source: catalogPath, revision: catalogRevision }],
  }],
}
```

The source defaults to the dimensionless entity variant. Supply `sourceContext` to name a specific source variant. The optional `context` further narrows the relationship. Both endpoints must exist when the graph is compiled. A standalone host passes both `entities` and `relations` from `runProviders` into `buildSemanticIndex`; the CLI does this when building the Site. The sharded Reader exposes the catalog's evidence in outgoing and incoming queries.

## Render a custom block without its extension

A native custom block can carry a nonempty `fallbackText` alongside its name, version and attributes. A host that registers the projection sees the semantic result. A text-only host can call `composeView` with its own selection of extensions and pass the resulting content directly to `projectContent`. When the projection is missing, readers see the author's literal text and both targets report a source-attributed warning. A missing extension with no text alternative still raises a diagnostic. If a registered projection fails validation, the host receives that error.

Generated Site sections can forward `view.content.losses` alongside their Markdown so the published artifact and projection-completeness check retain the warning.

## Review changes to a draft

Call `session.review()` before committing an edit session. It returns the base revision and the difference between that stored value and the working draft. You can also call `diffContent(before, after)` directly. A Markdown patch identifies the exact original text at a UTF-16 range. A block patch identifies a single splice of the changed block run. Both preserve the common prefix and suffix. A format or document-metadata change returns an explicit replacement for review. When applying a reviewed change through a store, use the base revision as the commit precondition.

## Commit related drafts together

An editor can require an `AtomicContentStore` when one change creates an article and the fragment it includes. It exposes `commitBatch` in addition to single-document revision checks.

```ts
await store.commitBatch([
  { id: "fragment:hours", expected: null, value: { format: "markdown", source: "Open Friday." } },
  { id: "article:notice", expected: article.revision, value: updatedArticle },
])
```

Every draft revision must match. If either write fails, both drafts keep their previous values. A successful result contains the saved revisions in input order. Publishing them is a separate choice. A host that only offers single-document commits can omit this capability. Adapter authors can run `verifyAtomicContentStore` from `@docs-sdk-dev/core/testing` against a disposable store.

For an adapter supplied at runtime, `supportsAtomicDrafts(store)` and `supportsPublication(store)` from `@docs-sdk-dev/core/edit` narrow its TypeScript type without reading or changing stored content. The editorial FAQ example saves the preview as a draft on a basic adapter. When the adapter also supports publication, it publishes the reviewed revision and can restore the previous release.

Use `supportsDraftWatch(store)` to discover draft observation. The memory and file adapters expose `store.watch(id, { signal })` as an async iterable. It yields the current draft or `null`, then yields a value when its sampled revision changes. Subscribe after authorizing the document ID. The file adapter observes commits from other instances using the same directory. Polling can coalesce changes between samples. Pass an abort signal to stop a pending wait.

Use `verifyStoreCapabilities(createDisposableStore)` from `@docs-sdk-dev/core/testing` to exercise revision checks, competing writes and any supported batch or publication contract. The factory must create an empty, isolated store each time. The result reports which contracts passed. For example, the file adapter reports `{ drafts: true, atomicDrafts: false, publication: true }`.

## Reuse a provider across process restarts

Pass `{ cache, hostRevision }` as the fourth argument to `runProviders`. Supply a private cache per project. Set `hostRevision` to the deployment ID that covers the provider code, dependencies and configuration. Each provider opts in by declaring its complete `inputs` and implementation `revision`. The host must capture external data used by that provider as versioned inputs.

A cache implements `get(providerId, key)` and `set(providerId, entry)`. Both may finish asynchronously. Return the stored entry with its original key and typed asset bytes, or `undefined` on a miss. Core checks the key before reusing the output. A normal JavaScript `Map` also satisfies this contract.

The repository's SQLite help example runs both the OpenAPI provider and an independent relation provider. Run it twice with the same database and deployment ID to observe the second process reuse both outputs:

```sh
node --experimental-sqlite --import tsx examples/content/src/cached-help.ts examples/content /tmp/docs-sdk-help.sqlite local-release-1
```

## Complete document references in your editor

After building, generate declarations for your host application. Pass a module publication directory instead of `dist/site` to include its public export names. An optional `--pin` after the directory verifies the inventory against a retained SHA-256.

```sh
docs typegen dist/site > docs-publication.d.ts
```

```ts
import type { DocumentId, SectionId } from "./docs-publication"

const page = "guide/getting-started" satisfies DocumentId
type GettingStartedSection = SectionId<typeof page>
```

The declarations also export `PublicExport` and `InventoryRevision`. A section can be available in only some editions. Use the Reader result to check availability in the selected context. Regenerate the declarations when the host adopts another publication.
