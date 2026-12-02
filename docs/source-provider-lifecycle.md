# Producer extraction and navigation hooks

A project capture owns one input reader and extraction queue. Legacy ContentProvider declarations in `providers` and `sources` enter this queue together with native Source adapters. Distinct provider objects with conflicting IDs are rejected. Registering the same provider object through both configuration spellings runs it once.

A Source can reuse a registered provider’s verified facts through `context.readProvider(id)`. This returns a detached copy from the same capture. Collections using the same Source instance share extraction. The legacy provider retains its declared-input cache policy and validation of assets, diagnostics, facts and relations. Native record caches validate observed reads, missing paths, globs and declaration lookups. A cacheable Source joining a declared-input provider verifies the producer revision, input revisions and returned facts before reusing its own records. A join consuming a per-run provider executes in each capture. The shared queue handles in-flight work and cache restore. Durable stores retain the evidence and invalidation rules specific to each output format.

Run `docs sources inspect` to see provider and native Source inputs in one report. A join lists its provider IDs and the source revisions they read. Publication provider receipts keep their established format. [Compatibility and invalidation tests](../tests/source-cache.test.ts) · [Installed project and receipt tests](../tests/source-composition.test.ts)

## Authorized external inputs and cancellation

A project may set `access` alongside `sources` in `docs.sources.json`. For example, `{"authority":"docs-build","external":["articles"],"timeoutMs":10000}` grants only the registered articles input. Without this optional policy, existing projects can still use their declared sources. A host launching the build may further narrow the grant through the final `buildProjectSite` argument from `@docs-sdk-dev/cli`. Both policies must allow a requested source. Source/Provider caches include the effective authority revision. Changing authority invalidates the prior results even when the source bytes match.

Use `docs sources sync articles` to capture an HTTP JSON source. The host manages the endpoint, bearer credential, pagination and request limits. During a build a native Source can call `ctx.external("articles")`; the legacy provider equivalent is `read.external("articles")`. Both return the same pinned capture without network access. A direct read of the mounted input follows the same permission checks. The inspection receipt records the input path, content revision and opaque access revision. Live HTTP and credential values stay in the sync host.

A native Source observes `ctx.signal` and a provider observes `read.signal`. The CLI passes interrupts to build, source inspection, sync and restore. The extraction deadline fails a cancelled candidate even if an asynchronous adapter ignores the signal. Trusted adapters must observe it to stop their own pending work. Synchronous JavaScript remains cooperative. Project builds commit provider and Source reuse only after successful publication. The tests exercise cold and warm runs, authority and data changes, repeated failures, a CLI build deadline, interrupted HTTP synchronization and recovery. [Production host tests](../tests/source-access.test.ts)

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

## GitHub release notes from a capture

Save the GitHub REST repository releases array in a project file. A regular build tracks that file and publishes a document for each published or prerelease record. Drafts contribute no document or semantic fact. The numeric GitHub release ID remains stable through title, tag and body edits. A pinned Reader can follow a release section's `derivedFrom` relation to the recorded release fact, its source file and captured digest.

```ts
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { githubReleases } from "@docs-sdk-dev/core/sources"

export default {
  collections: [defineCollection({
    id: "releases",
    from: githubReleases({ file: "github-releases.json" }),
  })],
}
```

Supply the captured pages as one complete array. Network access, credentials and pagination belong to the caller that prepares the snapshot. A malformed record or repeated published ID reports the source field. The ordinary build and independent Reader consumer run in `tests/github-releases.test.ts`.
