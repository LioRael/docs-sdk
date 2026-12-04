# Source extraction and navigation hooks

A project capture owns one input reader, extraction queue, and Source session. Register a fact, relation, or asset producer under `sources` in `docs.config.ts` or in an Extension. Register a document or catalog placement with a Collection that names its Source. Duplicate Source IDs identify the conflicting declarations.

A Source can read another configured Source through `context.readSource(source)`. The result includes detached records and any emitted facts, assets and diagnostics. The host tracks the dependency, checks for cycles, and carries access restrictions forward. Collections using the same Source instance share a capture. A Source can declare its input files and permitted output categories. A receipt records tracked reads, missing paths, globs, declarations, upstream receipts and output revisions.

Run `docs sources inspect` to read the receipts. Node hosts can supply a durable `SourceCacheStore` to `createSourceCache` from `@docs-sdk-dev/node/sources`. The store receives a successful generation as a batch. A Source can declare `cache: { version, inputs: "context" }` when its output is deterministic for its captured inputs and options. [Source composition and receipt tests](../tests/source-composition.test.ts) · [Declared output and cache tests](../tests/source-publication.test.ts)

## Authorized external inputs and cancellation

A project may set `access` alongside `sources` in `docs.sources.json`. For example, `{"authority":"docs-build","external":["articles"],"timeoutMs":10000}` grants access to the registered articles input. Build hosts can further narrow the grant. Cache identity includes the effective authority revision.

Use `docs sources sync articles` to capture an HTTP JSON source, then use `context.external("articles")` during a build to read the pinned bytes. Credentials and network requests stay in the sync host. The inspection receipt records the input path, content revision and opaque access revision.

Pass `context.signal` to asynchronous work. The extraction deadline rejects a cancelled candidate and propagation relies on the adapter observing the signal. A failed candidate leaves the previous publication and committed cache generation active. [Authority and cancellation tests](../tests/source-access.test.ts)

## Navigation

An extension can transform authored navigation before the public navigation tree is compiled. Extension dependencies run first. Independent extensions follow registration order. A hook receives a detached copy of the current tree, the view name and edition dimensions, and returns navigation definitions. Duplicate placements, invalid targets and failed callbacks identify the responsible extension. The publication contains the final tree and the ordered extension descriptors; Reader never calls the producer hook.

```ts
import { nav } from "@docs-sdk-dev/core"
import { defineExtension } from "@docs-sdk-dev/core/extensions"

export const support = defineExtension({
  id: "support",
  version: "1",
  navigation: {
    transform(tree, { view }) {
      return view === "sidebar"
        ? [...tree, nav.link("Support", "https://example.org/support")]
        : tree
    },
  },
})
```

These are trusted project transformations. The hook receives data and has no injected file, network or write capability. Config modules have the same trust boundary as other producer extensions. The no-JavaScript Site and the independent Reader consume the same navigation revision. [Publication and ordering tests](../tests/navigation-views.test.ts)

## GitHub release notes from a capture

Save the GitHub REST repository releases array in a project file. A regular build tracks that file and publishes a document for each published or prerelease record. Drafts contribute no document or semantic fact. The numeric GitHub release ID remains stable through title, tag and body edits. A pinned Reader can follow a release section's `derivedFrom` relation to the recorded release fact, its source file and captured digest.

```ts
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { githubReleases } from "@docs-sdk-dev/core/sources"

export default {
  collections: [
    defineCollection({
      id: "releases",
      from: githubReleases({ file: "github-releases.json" }),
    }),
  ],
}
```

Supply the captured pages as one complete array. Network access, credentials and pagination belong to the caller that prepares the snapshot. A malformed record or repeated published ID reports the source field. The ordinary build and independent Reader consumer run in `tests/github-releases.test.ts`.
