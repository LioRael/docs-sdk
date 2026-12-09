# Docs SDK Reader

Read the [installed guides](docs/index.md) for this release. The package declarations give the exact API signatures.

Read immutable documentation publications in Node, browsers or embedded applications. The default entry point has zero install dependencies. The host supplies bytes and SHA-256 and controls which publications are accessible.

```js
import { openPinnedReader, createSemanticLoader } from "@docs-sdk-dev/reader"

const publication = await openPinnedReader(expectedInventorySha256, host)
const identity = { scope: "guide", id: "setup", dimensions: { version: "v2" } }
const section = await publication.reader.read(identity, "body", "install")
const facts = createSemanticLoader(publication.manifest.semantic, publication.readText)
const component = await facts.resolve("component:components/button", identity.dimensions)
```

Document lookup reads the verified manifest. Section reads fetch the selected section. Modern manifests index heading ranges, and short headings in large sections have their own verified file. The Core compatibility entry point supplies the Markdown grammar for heading reads against older manifests. Both readers can read entire documents and sections in historical publications.

Import `composeView` from `@docs-sdk-dev/reader/composition` to resolve fragment includes, slots and fact pins against a semantic reader. The returned portable blocks and dependency receipts can be consumed directly by the host.

### Apply team knowledge at a slot

`composeOverlays` uses the same fragment includes, slots and source policies as `composeView`. A consumer supplies the entity for its example and pins the upstream content it reviewed.

```js
import { composeOverlays } from "@docs-sdk-dev/reader/composition"

const result = composeOverlays(
  view,
  [
    {
      owner: "support",
      entity: "fragment:team-install",
      slot: "example",
      priority: 10,
      context: { version: "2" },
      upstreamFactRevision: reviewedUpstreamFact,
    },
  ],
  semanticReader,
)
```

A ready result holds the composed blocks, source dependencies and a portable receipt for all candidates, including shadowed owners. The highest priority wins each slot. Equal winning priorities, competing placement overrides, missing targets and changed upstream pins return diagnostics. The host selects eligible overlay providers and grants projection permissions.

When upstream content and the team override are separate publications, open each through the host's permitted Reader transport and read its stable export. `composePublishedOverlays` accepts those exact results directly. The upstream export is a semantic content tree with a named slot. Team exports may be plain Markdown. Supply any additional referenced exports as the fourth argument. Conflicting publications claiming the same entity block composition.

```js
import { composePublishedOverlays } from "@docs-sdk-dev/reader/composition"

const guide = await official.readExport("setup", edition)
const note = await team.readExport("setup-policy", edition)
if (guide.status === "exact" && note.status === "exact") {
  const composed = composePublishedOverlays({ id: "help-panel", context: edition }, guide, [
    {
      slot: "example",
      owner: "support",
      priority: 1,
      content: note,
      upstreamFactRevision: reviewedGuideRevision,
    },
  ])
  // Save a ready receipt in the optional project documentation lock.
}
```

The receipt identifies the package, version, inventory and public export of each input. A changed team publication is visible during lock verification even when the Markdown bytes match the previous version.

### Inspect verification evidence

`createEvidenceReader(publication)` from `@docs-sdk-dev/reader/evidence` queries individual facts from an opened publication. For example, `await evidence("example:solid/counter", {}, { contracts: true })` returns per-check Example Runtime outcomes, versioned source provenance and contract findings for that variant. An older publication without a matching verifier receipt returns empty checks. For an installed documentation module, call `module.evidenceFor(publicName, context)` to query its exported fact directly. A Markdown-only module can omit semantic shards. For a page or section in such a module, `evidenceFor` returns `published-content` with the edition, source locations, publication digest and SHA-256 of that Markdown artifact. Verifier checks require separate evidence. A contract finding can be waived and still appears with its reason.

`assessFactCheck(receipt, current)` checks the exact entity and revision, installed dependency versions, validator identity and version, and measured environment digest before reusing a result. Compute the environment digest by hashing the UTF-8 bytes of `evidenceEnvironmentPayload(target, toolchain, lockfileSha256)` with SHA-256. A skipped check stays unverified, and a stale result names the fields that changed. The host decides which pinned publication and validator it trusts.

### Query a collection

`defineQueryView` from `@docs-sdk-dev/reader/collection` filters, sorts and groups records by typed fields. It reads records that the host supplies under a source name; project configuration uses `defineSourceView` and `defineDocumentView` from `@docs-sdk-dev/core/authoring` instead. Supply records from your collection or read published facts with `docs.entities(type, project, subjectPrefix)`. The projection receives the provider's data and entity ID. The prefix limits shard reads. Each record retains its edition, revision and provenance.

```ts
const directory = defineQueryView<{ title: string; deprecated: boolean }>({
  id: "deprecated-apis",
  from: "apis",
  where: { deprecated: true },
  sortBy: "title",
  link: (item) => ({ href: apiRoute(item.id), title: item.value.title }),
})
const records = await docs.withContext({ version: "v2" }).entities("api", readApiMetadata)
const result = directory.resolve(new Map([["apis", records]]), {
  context: { version: "v2" },
  limit: 20,
})
```

The result includes stable IDs, navigation and portable content. After a source change, resolve the same view again and pass the two selections to `diffCollectionViews` to find new, removed, moved and revised members.

A host can compose local sections with named document exports from other verified publications. Pass the opened modules to `openDocs({ revision, host, packages: [module] })`, then call `docs.compose([doc("guide/start"), packageDoc("controls", "install")])`. Import `doc` and `packageDoc` from `@docs-sdk-dev/reader`. Results retain the requested order and the current reading context. An external result carries its software version, inventory revision, identity, source provenance and projection losses. The host selects one publication per package. An undeclared export reports missing, while an unsupplied package raises `DOCS_REFERENCE_DENIED`.

To reuse a named composition, pass a `ContentView` such as `{ id: "integration", content: [include(doc("guide/start")), include(packageDoc("controls", "install"))] }` to `docs.compose(view)`. Import `include`, `doc`, `packageDoc` and the `ContentView` type from `@docs-sdk-dev/reader`. To publish a composition as a page, include the same documents from an authored document.
