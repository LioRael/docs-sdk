# Docs SDK Core

Read the [installed guides](docs/index.md) for this release. The package declarations give the exact API signatures.

`@docs-sdk-dev/core` defines templates and collections, compiles them to framework-independent documents, and generates Markdown and Manifest artifacts. It ships ESM with TypeScript declarations.

To consume an existing build, import the standalone reader and supply the manifest and an artifact loader:

```ts
import { createReader } from "@docs-sdk-dev/reader"

const reader = createReader(manifest, readText)
const section = await reader.read({ scope: "components", id: "button", dimensions: {} }, "props")
```

Reader uses heading offsets and precomputed excerpts from the publication. Rebuild any publication created before heading offsets were generated if you need heading-level reads.

A read loads the selected artifact. A missing edition or section returns `null`. `reader.resolve(identity)` explains a miss as `not-found` or `unsupported-context` with the editions that exist.

The same entry provides `createSemanticLoader(manifest.semantic, readText)` for the build's sharded semantic index (entities, context variants, relations and trace, loading only the shards a query reaches), `createSemanticReader(index)` for a complete in-memory index and `createDirectoryNavigation(documents)` to group published documents by scope. For producer-side analysis, import `buildNavigation`, `analyzeImpact` and `checkContracts` from Core. `analyzeImpact({ changes, sources, roles, semantic })` explains which documents, sections and entities a set of file changes affects, using the build's `dependencies.json`. `checkContracts(index, reader, options)` evaluates documentation contracts (built-ins or your own) and returns findings with source evidence.

## Compose content without a site

```ts
import { parseContentMarkdown, projectContent } from "@docs-sdk-dev/core/content"

const { source, ranges, content } = parseContentMarkdown("Use **a token**.")
const { html, markdown, losses } = projectContent(content)
```

`ranges[i]` locates block `i` in the original source string using half-open UTF-16 offsets. Persist the source revision alongside ranges if you store them. Structured paragraphs and headings support text, inline code, strong and emphasis. Other Markdown blocks retain their syntax. Check `isContentTree` when accepting parsed JSON. HTML projection uses the default site's sanitizer and returns projection losses.

For reusable content, supply independent entities to `buildSemanticIndex([], { digest, entities })` and check its diagnostics. Store a content tree on an entity and include shared entities with `{ type: "include", target: "fragment:auth" }`. A view supplies a placement ID, the root entity ID and a context. `composeView(view, reader, extensions)` resolves includes, checks optional fact revision pins, and tracks the exact variants and evidence used by custom blocks. To replace a named slot for one placement, pass `overrides: { footer: blocks }` on the view. Omitting the slot keeps its authored fallback and an empty array suppresses it. The resolved content is serializable. Project it to Markdown or HTML, or render its blocks in your own host. `affectedViews(previousViews, nextReader)` rechecks those reads for unchanged placement definitions and extensions. Recompose if the host changes either.

The [standalone help example](../../examples/content/src/help.ts) consumes OpenAPI facts from four placements. Its [Docs Site integration](../../examples/content/docs.config.ts) publishes the same facts and retains their source trace.

A fragment can declare a top-level block such as `{ type: "slot", name: "footer", fallback: [] }`. Each include may supply `overrides: { footer: [...] }`. Omitted slots use the fragment's default. An empty replacement suppresses it. Only selected content contributes reads. Undeclared or duplicate slot names fail composition. Overrides apply to one include, including when the same fragment occurs elsewhere in the document.

Use `detachFragment(include, context, reader, extensions)` to capture an independent copy of the selected literal blocks and a source receipt. Persist the returned content under a host-owned identity. The receipt explains its origin and the detached content has no live includes. The [external Markdown example](../../examples/content/src/faq-fragment.ts) uses an existing Fumadocs FAQ as a live help view and a frozen release note.

## Build an archive from typed records

`@docs-sdk-dev/reader/collection` accepts records with a stable ID, typed value, optional context, source revision and provenance. Run `queryCollection(records, { context, filter, compare, offset, limit, groupBy })`. Each identity contributes its most specific matching edition. Ambiguity produces a diagnostic. ID breaks sort ties. Groups contain members of the selected page, in result order; total counts every matching record before pagination. Return a label or an array of labels from `groupBy`. An empty array leaves the record ungrouped. Use `groupCollectionItems(items, item => item.tags)` to group an already selected page without resolving or sorting its records again.

The host revision must cover the fields and evidence its view displays. Re-run against updated records, then call `diffCollectionViews(before, after)` for added, removed, updated and moved page members and the total count change. The [Markdown blog example](../../examples/blog/src/archive.ts) renders article HTML and a grouped public archive, excluding drafts, without a semantic index or Site build.

## Run a shift handoff board

With this version of `@docs-sdk-dev/core` installed in a Node project, save this example as `handoff.mjs` and run `node handoff.mjs`. The same equipment record has two authored editions. The board selects the French edition and emits HTML for a display and Markdown for a handoff message. The host supplies stable IDs and revisions for its records.

```js
import { queryCollection } from "@docs-sdk-dev/reader/collection"
import { parseContentMarkdown, projectContent } from "@docs-sdk-dev/core/content"

const records = [
  { id: "press", revision: "en-1", context: { locale: "en" }, value: "Check **coolant**." },
  {
    id: "press",
    revision: "fr-1",
    context: { locale: "fr" },
    value: "Vérifiez le **liquide de refroidissement**.",
  },
]
const { items } = queryCollection(records, { context: { locale: "fr" } })
const board = items.map((item) => projectContent(parseContentMarkdown(item.value).content))
console.log(JSON.stringify(board))
```

## Edit and publish authored content

`@docs-sdk-dev/core/edit` provides a revisioned store contract, an in-memory implementation and an edit session for Markdown source or native block trees. Create a document with `store.commit(id, null, value)`. Open a session with `createEditSession(await store.read(id), store)` after checking that the read succeeded. Apply a batch of patches, inspect `session.preview()`, and commit against the original revision. A stale writer receives `DOCS_REVISION_CONFLICT` and retains its working copy.

Markdown replacement uses half-open UTF-16 offsets in the current working string and verifies the expected text. Surrounding source stays byte-for-byte equivalent in UTF-8. A structured splice inserts, removes or replaces blocks. Move destinations are indexed after removal. An invalid patch rejects the whole batch.

The in-memory store keeps draft and public reads separate. Publish with the expected live release (initially null) and a map of selected document IDs to reviewed draft revisions. A release pins exactly that selection. Read an earlier publication by release revision or restore it with `rollback(expectedLive, previousRevision)`. These operations publish authored content in memory. A host owns persistent storage, authorization and delivery of rendered artifacts.

The [editorial preview example](../../examples/content/src/editorial-preview.ts) previews an FAQ change in embedded help, publishes the reviewed revision and rolls back while keeping the newer draft.

Use `upgradeContentJson(source, schemas, filename)` from `@docs-sdk-dev/core/content-json` to review registered migrations throughout a native document. Pass a block schema map or an object with separate `blocks` and `annotations` maps. Both this function and `upgradeContentBlocks(tree, schemas)` visit locally owned blocks and marks, including table cells, nested lists, slot defaults and include overrides. Custom attributes and host metadata are opaque. The returned `source` contains the exact candidate bytes as text and `ranges` addresses its top-level blocks. A current document keeps its original formatting. A failed migration reports its source line. Compare the source revision before saving a reviewed candidate. Referenced fragments are independently owned documents.

Use `readPublicationArtifacts(inventoryRevision, host)` from `@docs-sdk-dev/reader` to replicate an already built edition. The async iterator yields the verified manifest first, then each other verified artifact, and finally the original `artifacts.json` bytes. Treat all output as provisional until iteration succeeds. Stage entries using their publication keys and expose a revision only after the full copy. The offline React portal demonstrates this using SQLite.

## Sitemaps

Import `sitemapXml` from `@docs-sdk-dev/core/sitemap` to serialize an ordered list of published pages. Pass each page's absolute canonical `url`. For localized pages, supply `alternates` as a list of `{ locale, url }` pairs including the page itself. Serve the returned XML at the site's sitemap URL.

## Inline annotations

A native content tree can wrap formatted inline children in an `annotation` carrying a host-defined name, JSON attributes and an optional positive version (default 1). Pass an `annotations` map to `projectContent` to select the projection for each name.

```ts
import { projectContent, type AnnotationProjection } from "@docs-sdk-dev/core/content"

const annotations = new Map<string, AnnotationProjection>([
  [
    "handbook.term",
    {
      schema: { version: 1, validate: (attrs) => typeof attrs === "string" && attrs.length > 0 },
      project: (term) => ({ type: "link", url: "/terms/" + encodeURIComponent(String(term)) }),
    },
  ],
])
const page = projectContent(
  {
    schemaVersion: 1,
    blocks: [
      {
        type: "paragraph",
        children: [
          {
            type: "annotation",
            name: "handbook.term",
            attrs: "edition",
            children: [{ type: "text", value: "edition" }],
          },
        ],
      },
    ],
  },
  { annotations, source: "guide.json" },
)
```

The host supplies trusted projection code. Its wrapper can be a link, strong, emphasis or strikethrough. The schema can migrate older attributes one version at a time on a copy. An unknown name leaves the formatted children visible and adds a warning to both Web and Markdown projection records. Invalid registered attributes and projections that would nest links raise a diagnostic. The original JSON stays available for editing.

An annotation projection can declare `allowsSource(origin)`. A standalone caller supplies the trusted `origin` beside `source` in `projectContent`. For composed content, pass `{ annotations, blocks }` as the projection options to `composeView` or `detachFragment`. The resolver uses the selected entity and provenance or the placement that supplied an override. It evaluates the policy before migration and validation, then converts the mark to a portable wrapper. A decline keeps the formatted children and records projection losses. Detached content preserves that resolved result and its source receipt.

## Source policy for a custom block

Set `allowsSource(origin)` on a trusted `BlockProjection` when only some content owners should be able to invoke it. An entity origin carries its ID, selected variant ID and provenance records. An override supplied directly by the host view carries the placement ID. A slot default belongs to the entity declaring the slot. A slot override belongs to the entity or placement supplying that override, even when composing or detaching nested includes.

The sign-in example checks the article ID and every provenance record before running its API lookup. A declined projection uses the authored `fallbackText` and records a loss for Web and Markdown. Without an alternative it raises `DOCS_CONTENT_BLOCK_SOURCE`. The check runs before schema validation, migrations or the projection callback. The host controls the registered callbacks and supplies the reader and its provenance.

## Native recordings

A `media` block supplies `kind: "audio" | "video"`, a title and an absolute HTTP or HTTPS URL. Supply `transcript: { title, url }` to associate an authored text alternative. The HTML player’s caption links to the recording and the transcript. Markdown renders both as labeled links and records the reduction of the player. The host serves the recording and transcript at their URLs.

### Navigation views and semantic outlines

Use `site.navigation.views` for explicit placements. The Site reads `sidebar` and `header` independently. An absent view keeps the automatic directory navigation, including folder metadata. Additional names are available to embedded hosts. Placement order follows the definition, collection entries follow document order, and queries use the published semantic index and the current edition.

```ts
import { defineNavigation, nav } from "@docs-sdk-dev/core"
import { defineOutline } from "@docs-sdk-dev/reader"

export default {
  site: {
    navigation: {
      views: {
        sidebar: defineNavigation([
          nav.group("Learn", [nav.document("guide/start")]),
          nav.group("Reference", [nav.collection("commands")]),
          nav.group("Deprecated", [nav.query({ type: "api", where: { deprecated: true } })]),
        ]),
      },
    },
    outline: defineOutline({ depth: [2, 6] }),
  },
}
```

A publication reader's `navigation(identity, view, placement?)` returns ordered nodes, breadcrumbs and neighbors. Links use each edition's canonical route. When a page appears twice, the first placement is the default. A host router may retain the other placement's ID. Supply a stable `id` for groups that are renamed or localized. A view omits unavailable editions and reports unknown document references and cycles.

`reader.outline(identity, { include, depth })` selects semantic entries from the same section IDs and heading anchors used by `reader.read`. A template fragment may supply `outline: [{ anchor, kind, text, reference }]` for a rendered section or heading. An optional `parent` places a contribution under an earlier canonical anchor. If a filter hides that parent, the child appears under its nearest visible ancestor. The publisher rejects missing anchors and duplicate contributions. The built-in API reference contributes endpoint and response entries. Configure `site.outline` to opt into this model's full depth on the Site. Older manifests provide their recorded sections and headings.

### Edition dimensions

In `docs.config.ts`, use `dimensions: defineDimensions({ platform: { label: "Runtime", values: ["web", "ios", "android"], default: "web", fallback: "web" } })`. The key order controls the display and route axis order. A declared list orders the offered choices and validates published values. Omitting the list discovers values from each document's editions. A fallback selects a real edition of that document while retaining its other axis values. Missing choices have no href. `urls` still controls URL style and omission of default version/locale segments. The existing dimension order array and `editions` settings remain supported.

### Captured catalog sources

`@docs-sdk-dev/core/sources` exports `storybook({ index })` for a built Storybook v4/v5 index and `designTokens({ source })` for design-token JSON. Pass either instance to `defineCollection({ id, from })` to publish facts. Add a template to publish pages, or pass the same instance to `enrichSource` to join records by stable keys. Story facts retain the original Storybook IDs and their metadata. Token facts retain authored and resolved values, inherited types, and alias dependencies. Use `$extends` for group inheritance and local `$ref` pointers for whole values or nested properties. Missing targets, cycles and remote references produce a located diagnostic.

After publication, `openDocs(...).collection("stories", project, { type: "storybook" })` reads a named facts collection from the pinned semantic shards. The projection receives the published entity data and its identity. Pass those records to `defineQueryView(...).resolve()` from `@docs-sdk-dev/reader/collection` for edition-aware selection, grouping and pagination. A data view can omit `link` and consume `selection.items` directly.

A `defineSourceView` can group by a scalar or multi-label record field. Its `link` callback supplies the title and URL for each placed record. Site and Reader resolve the active edition before displaying the groups. Setting `route` also publishes a static directory page under the `views/<id>` document identity. Moving a routed query preserves that identity. Use `defineDocumentView` to place a query over published documents, and an Include in an authored document to compose document bodies. Explicit directory paths follow the project’s edition URL style and default aliases.
