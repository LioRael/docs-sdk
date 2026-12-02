---
description: "Use documentation behaviors from an app or script without a browser, such as picking a page's version and language with the Editions primitive, and render their parts in any framework."
---

# Primitives

A primitive puts one documentation behavior in one place: its state, the actions that change or query it, and the parts a page renders. Core holds the primitive and needs no browser or framework; the default site, a React app and a script all use the same one, so they agree on the answer.

## Editions

To pick the right page version and language for a reader, pass their preferred version and locale to `editions.resolve`. A server-side app can decide which page to send before the browser loads it, using the published manifest and the project’s `editions` policy. The same resolver accepts other document dimensions.

```ts
import { createEditions } from "@docs-sdk-dev/core/reader"

const editions = createEditions(manifest.documents, { editions: { defaultVersion: "v2", defaultLocale: "en", fallbackToDefaultLocale: true } })

editions.resolve({ scope: "cli", id: "install" }, { locale: "fr" })
// { status: "exact", document: … }  the v2 French edition: an unset version takes the default
editions.resolve({ scope: "cli", id: "install" }, { version: "v2", locale: "de" })
// { status: "fallback", document: … }  no German translation, so the English original
```

- `state(page)` gives the page's dimensions, one switcher per dimension with a choice for each value, and every edition.
- `switch(page, dimension, value)` changes one dimension and keeps the others.
- `resolve(document, context)` finds the edition for a reader's context: `exact`, `fallback` to the original of a missing translation, `entry` for the home page of a version the page is missing from, or `unavailable` with the editions that exist. It never quietly returns another language or version.

A switcher's link and `resolve` with the same context always reach the same page.

## Parts

`editionParts(state, text)` turns the state into parts, as UI SDK primitives do: each part names its element, its attributes and its text. A framework renders them as they are:

```ts
const parts = editionParts(editions.state(page))
// parts.dimensions[0].choices[0]
// { element: "a", text: "Deutsch (in English)",
//   attrs: { "data-slot": "edition-choice", href: "/cli/version/v2/locale/en/install/", hreflang: "en", "data-via": "fallback" } }
```

Style them by their attributes: `[data-slot="edition-dimension"]`, `[aria-current="page"]`, `[data-unavailable]` and `[data-via]`. The words come from `text`, which the site fills with its labels for the page's language. The site's switchers and the React example render the same parts.

### Use scope breadcrumbs in a host

Pass `buildNavigation(documents, current).sections` to `scopeBreadcrumbs` from `@docs-sdk-dev/core/reader`. Each item has a scope and the label used by the navigation tree. It links to the scope's first page in the edition selected by navigation. A scope appears as a plain label when it has no page of its own or when that first page is already current.

### Context on a provider relation

A relation inherits the dimensions of the source edition that declares it. A provider can narrow the relation further. For example, a `version=v1` source with a `requires` edge limited to `locale=en` contributes an edge for English v1. Redeclaring the source version as v2 on that edge raises `DOCS_RELATION_CONTEXT`.

For same-edition relationships, the compiler also checks that some target edition agrees on the dimensions both declare. A target can require additional dimensions, which callers supply when resolving it. The cross-edition relations `localizedFrom`, `variantOf` and `supersedes` may intentionally point to another edition. Give them a `targetContext` to identify the exact published target variant, including all its dimensions. Outgoing queries match the source edition. Incoming queries match the target edition. Translation declarations generate a `localizedFrom` edge when their source edition exists.

```ts
const [origin] = reader.relations("document:components/disclosure", {
  type: "localizedFrom", context: { version: "v1", locale: "fr" },
})
if (origin?.targetContext) {
  const english = reader.resolve(origin.target, origin.targetContext)
}
```

### Run a provider against captured inputs

A content provider declares its ID, implementation revision and a `collect(read)` function. Read source text through the supplied reader to record the exact source revisions. Return entities and any located diagnostics. `runProviders(providers, read)` works without pages or a Site and returns the facts and per-provider receipts.

A CLI project sets a `providers` array in `docs.config.ts`. The host reads from its project snapshot, combines contributions with the configured `entities`, and supplies the combined facts as the second argument to `collections(read, entities)`. Builds record receipts in `manifest.providers`; validation reports warnings and refuses provider errors. A provider's own filesystem, network and environment reads are outside the recorded read set.

A deterministic provider may declare a complete `inputs` array. Every listed input is required and enters the receipt, and its reader rejects undeclared paths. Dev builds reuse the provider output while its declared inputs, implementation revision and captured project code match. Leave the declaration absent when a provider discovers its inputs dynamically. Standalone hosts can share a `ProviderCache` between calls to `runProviders` using the fourth argument, `{ cache, hostRevision }`.

A deterministic `defineSource` adapter can declare `cache: { version: "1", inputs: "context", permissions: "public-v1" }`. Bump the version when extraction changes. Include a permissions revision if the adapter's allowed inputs or operations can change. Represent every other input through the source context or serializable adapter options. The development builder rechecks actual file reads, absent files, matching glob members, full file inventory access and installed declaration probes before reusing records. Project code, configuration and declared environment revisions participate in the host key.

The TypeScript component and OpenAPI adapters opt in for serializable options. Callback options and adapters without the declaration run again. Nested source joins re-execute the join and can reuse independently verified children. Each successful local build commits one generation in memory. Failed or superseded builds cannot replace it. Static publications contain the same artifacts in either mode.


### Declare a provider's outputs

Set `declaration.outputs` to the kinds a provider may produce (`entities`, `relations`, `assets` and `diagnostics`). You can narrow entity types with `entityTypes`. Declare `relations` when producing either independent relation contributions or edges attached to entities. The runner checks each result, including cache hits. Optional `runtime` and `credentialNames` describe what the host supplies. Keep credential values in the host.

The publication manifest retains this declaration and whether the provider declares captured inputs for cache reuse or collects each run. Providers using the earlier interface continue to work.

### Publish a provider asset

Return an `assets` array alongside `entities` from `collect(read)`. Each asset has a relative output `path` and a `Uint8Array` of bytes. The help example publishes the OpenAPI document it read at `downloads/sessions.openapi.json`. Standalone consumers can use the returned `runProviders(...).assets` map. Pass a byte digest function as the third argument to record an asset revision in each receipt.

The CLI records SHA-256 digests, rejects collisions with public files and generated routes, and verifies staged assets against their receipts. Run `docs impact` to see which provider files changed and `docs verify` to check the published inventory.

### Project a binary source

The CLI captures the original bytes of regular project files. A provider can publish a binary artifact from that snapshot and get input and output digests in its receipt. Standalone text-only hosts can omit the byte accessor.

```ts
const logoProvider = {
  id: "brand.logo", revision: "1",
  async collect(read) {
    const image = await read("content/brand.png")
    if (!image.bytes) throw new Error("This provider needs a binary source reader.")
    return { entities: [], assets: [{ path: "media/brand.png", bytes: image.bytes() }] }
  },
}
```

### Read a table as data

The help example includes a header reference table in each locale. `parseContentMarkdown` returns its columns in `align` and its cells in `rows`. The first row contains the column headings. Each cell contains inline nodes, including code and emphasis. Edit these values and pass the tree to `projectContent` to render Markdown and sanitized HTML. A table with unsupported cell syntax or uneven rows retains its exact Markdown source as one block.

To save a structured table edit back to its Markdown authority, project just that table and replace its original block. The remaining source retains its original bytes.

```ts
import { patchContent } from "@docs-sdk-dev/core/edit"

const range = parsed.ranges[tableIndex]
const draft = patchContent({ format: "markdown", source: parsed.source }, {
  type: "markdown.block",
  start: range.start,
  expected: parsed.source.slice(range.start, range.end),
  replacement: projectContent({ schemaVersion: 1, blocks: [editedTable] }).markdown.trimEnd(),
})
```

The replacement must parse as one complete block at the reviewed position. An edit that opens a fence and absorbs the following paragraph is refused. A store-backed editor can pass the same patch to its edit session and commit the reviewed revision.

### Read steps and tasks as a list

The authentication example nests a checklist inside numbered steps. Read `items` on a list block to inspect its paragraphs and nested lists. Each task exposes `checked`, including an explicit `false` for unfinished work. The Markdown reader preserves ordered starts and loose paragraphs. If any nested item uses unsupported syntax, it retains the source of the entire list.

### Review a command inside a Markdown procedure

A source editor can list blocks inside list items and quotations with `inspectMarkdownBlocks`. Each entry includes its Markdown node type, child-index path and UTF-16 range. The range includes continuation prefixes between lines. Keep those prefixes when editing a fenced command in a quotation or numbered step.

```ts
import { inspectMarkdownBlocks, patchContent } from "@docs-sdk-dev/core/edit"

const command = inspectMarkdownBlocks(source).find(block => block.type === "code")
if (command) {
  const expected = source.slice(command.start, command.end)
  const draft = patchContent({ format: "markdown", source }, {
    type: "markdown.block", path: command.path, start: command.start, expected,
    replacement: expected.replace("gate status", "gate open"),
  })
}
```

Review the listing against the source revision held by the edit session. Saving checks the selected path, original slice and surrounding block boundaries. Committing the session also checks the store revision.

The CLI and MCP expose the same workflow for locally owned `.md` sources under `content/`. Run `docs block inspect '{"file":"content/pages/guide/gates.md"}'` to obtain the top-level `blockIndex`, numeric child `path`, and `sourceRevision`. Page listings begin after YAML frontmatter and report offsets into the original file. Other Markdown sources use the entire file. To retrieve the original text before editing, call `docs block read` or the read-only MCP tool `block_read` with that selector and revision. The response includes the exact source `text`. For long blocks, repeat the request with `cursor` set to `nextCursor` and concatenate the chunks. The default limit is 8,192 UTF-8 bytes. Set `maxBytes` between 4 and 65,536 to change it. For native JSON the same operation also accepts a block ID and a path to a nested value, retaining the original quoting and whitespace.

Use the resulting text to prepare a replacement, then pass the selector and revision to `block.preview`:

```sh
docs block preview '{"file":"content/pages/guide/gates.md","blockIndex":0,"path":[0,0],"expectedSourceRevision":"<sourceRevision>","replacement":"Open the east gate."}'
```

Review the returned `before` and `replacement`. To save, pass the same request to `docs block apply` with `expectedSnapshot` and `candidateRevision` from the preview. A write-enabled MCP client can call `block_apply` with the same fields. All three operations work with `--no-project-code`.

### Locate a nested native block

Run `docs block inspect '{"file":"content/article.json"}'` to list authored blocks in source order. The listing follows quotations, list items, slot fallbacks and include overrides in this file. Each entry includes the top-level selector, its nested `path`, and the UTF-16 offsets `start` and `end`. Custom attributes remain user data. For longer listings, pass `nextOffset` as `offset` and the returned `sourceRevision` as `expectedSourceRevision`.

Copy an entry's `blockId` or `blockIndex` and its `path` into `docs block preview`. You can append field names and array indices to edit a value within that block. For example, the first paragraph in an unaddressed quotation can be edited with `blockIndex: 0` and `path: ["blocks", 0, "children", 0, "value"]`. A positional edit requires the inspected `expectedSourceRevision` so a reordered quotation cannot redirect the edit. Apply the returned candidate using the same selector, path and replacement, the original source pin and the reviewed snapshot and candidate revision.

### Upgrade a native document to version 2

Run `docs content-upgrade preview '{"file":"content/article.json"}'` or call `content_upgrade_preview` over read-only MCP. Review the returned candidate. Version 2 assigns stable IDs to unaddressed top-level blocks and retains existing IDs and the surrounding document metadata. Set `includeCandidate: false` to request only the version, digests and block count.

To commit, pass `file`, the preview's `sourceRevision` as `expectedSourceRevision`, and `candidateRevision` to `docs content-upgrade apply` or MCP's write-enabled `content_upgrade_apply`. The host checks the file revision and recomputes the exact candidate under the source lock. An identical retry reports `already_current`. These operations work without loading project code.

### Resolve a reference to another project

Pass the publications your host trusts to `createReferenceReader` from `@docs-sdk-dev/core/reader`. Each entry supplies a project name, the SHA-256 of its published inventory, and a host that reads bytes and computes SHA-256. A reference carries the same project name and inventory revision, plus the entity ID and requested context. Two teams can both publish `api:status` without coordinating their local IDs. The React portal recipe uses this contract to render the selected API operation.

Unknown projects and unknown publication pins have distinct results. Known publications use the same edition resolution as local semantic readers. The reader verifies the inventory, manifest and requested shards on demand. An older reference keeps selecting its original publication while that pin is available.

A provider can set `externalReferences` on an entity variant to publish its dependencies in other projects. Each reference names a project, inventory SHA-256, entity ID and target context. The registry only opens hosts the application has registered. Use the same pinned references to trace sources or review who consumes a particular published variant.

```ts
const steps = await reader.trace(portalPage, 64)
const report = await reader.consumers(publishedApi, [portalPage, releaseGuide], 64)
if (report.status === "exact") {
  for (const match of report.consumers) console.log(match.root, match.path)
  for (const miss of report.unchecked) console.log(miss.reference, miss.reason)
}
```

The traversal bound applies to each root. Independently published releases of a project remain distinct even when their local entity IDs match.

To review a newer release before updating a reference, use `reader.review(publishedApi, candidateInventoryRevision, [portalPage, releaseGuide])`. The candidate resolves the same project, entity and context. A successful review reports changes to the selected edition, facts, provenance and declared external references. The consumer paths show which roots still use the original pin. Missing candidates or unresolved editions retain their specific resolution status and any consumer paths found for the original release. The application can use this report to review a pin update.

### Use content owned by another Git project

The Node adapter in `@docs-sdk-dev/cli/git-source` reads a trusted local Git clone. Resolve a ref when updating the lock, commit the returned JSON in your project, and restore from that lock on a fresh host. The clone must contain the pinned commit. The cache contains files named by their SHA-256 digests.

```ts
import { pinGitSource, restoreGitSource, openGitSource } from "@docs-sdk-dev/cli/git-source"

const lock = await pinGitSource(repository, "museum", "refs/tags/v1", "manual")
await restoreGitSource(repository, cache, lock)
const mount = openGitSource(cache, lock)
const help = await mount.read("help.md")
const origin = mount.provenance("help.md")
```

The Git help provider reads its lock through the project snapshot. It publishes the upstream commit, file path and content digest as evidence for an independently composable fragment. Reads work offline after restoration. The adapter accepts regular files, supports binary reads and limits each Git subprocess result to 64 MiB.

For a project-managed lock, declare a named source in `docs.sources.json`.

```json
{
  "schemaVersion": 1,
  "sources": {
    "museum": { "repository": "../museum", "ref": "refs/tags/v1", "directory": "manual" }
  }
}
```

Run `docs sources sync museum` to populate the cache and write `museum.git-lock.json` in the project root. Commit that file alongside the declaration. Run `docs sources restore museum` in CI to rebuild the cache at `.docs-sdk/git` from the recorded commit. Restore works when the configured ref points to a newer commit. Repeating it verifies the pinned Git tree and reuses identical cached files. It repairs missing or damaged cache entries.

To publish the restored Markdown as pages, add `"mount": { "scope": "handbook", "dimensions": { "locale": "en" } }` to the named source. The Site captures Markdown, MDX and folder metadata from the verified cache. Relative page links resolve inside the mounted tree. The manifest retains each page's upstream commit and path. Mounted pages omit the local edit link and a mount that collides with a local page fails before publication.

For images and downloads, add an explicit list such as `"assets": ["figures/Visitor Map.svg"]` inside `mount`. These paths are relative to the locked Git directory. A mounted page can link to a selected file with a relative URL such as `./figures/Visitor%20Map.svg`. The build publishes its verified bytes at `/source-assets/museum/figures/Visitor%20Map.svg` and preserves the link's query and fragment. The HTML link also follows the Site's deployment base path. Select the files your Site can publish publicly.

To give providers selected files, set `"providerInputs": ["api.json", "models.json"]` on the named source in `docs.sources.json`. The list contains exact paths relative to the locked Git directory. Include the entry file and any files the provider reads, including external schema references. `"providerInputs": true` exposes all locked files, and `false` or an empty list exposes none. A page `mount` can use the same lock independently of this selection.

For a source named `sessions`, the file `api.json` becomes `content/sources/sessions/api.json`. Add that logical path to the provider’s `inputs` and pass the normal snapshot reader to `extractOpenApi(read, path)`. Use `(await read(path)).bytes()` for a binary asset in the CLI host. The snapshot rejects unknown selected paths and local files at the same logical paths.

Copy the [pinned Git OpenAPI recipe](https://github.com/LioRael/docs-sdk/blob/main/examples/content/src/git-api.ts) into your project as `git-api.ts`. Choose a scope and register the provider. To also generate reference pages, register its collection.

```ts
import { defineConfig } from "@docs-sdk-dev/cli/config"
import { pinnedGitApi } from "./git-api.ts"

const sessions = pinnedGitApi({
  source: "sessions", scope: "sessions", entry: "api.json", dependencies: ["models.json"],
})
export default defineConfig({
  providers: [sessions.provider],
  collections: read => [sessions.reference(read)],
})
```

Each recipe instance owns its provider and optional collection. Register another instance with its own source and scope to reuse the same recipe. For an OpenAPI components catalog with schemas only, register its provider alone. Projects with API operations can use the default `api-documented` contract to ensure each operation has a related section.

Each provider receipt identifies the upstream repository declaration, commit and file path. Providers can copy the input’s `git` field into entity or relation provenance. To reproduce a publication, retain the source declaration, tracked Git lock and project files. Restore the locked commit into the cache before disconnecting. Builds then read the recorded bytes locally even if the upstream branch advances.

A named Git source can also use an HTTPS repository URL. Set `repository` to the remote URL and `ref` to a single branch, tag or commit. Sync fetches that ref into a temporary bare repository and records its origin and commit. Restore fetches the locked commit directly, even if the branch has advanced. When the server only advertises branch tips, restore fetches the configured ref’s history and reads the original commit from it. The pinned commit must still be reachable. Builds use the verified local content cache offline. Credentials belong in the host's Git credential helper.

## Serve a published subset

Give a portal or export job a pinned release and the document IDs its host has authorized. The view lists and reads only those documents. Publishing a newer draft or rolling back the live pointer leaves the captured view stable.

```ts
import { createPublishedView } from "@docs-sdk-dev/core/edit"

const release = await store.release()
if (release) {
  const manual = createPublishedView(store, release, authorizedDocumentIds)
  const contents = await manual.exportDocuments()
  const contentRevision = manual.revision(digest)
}
```

The content revision changes with visible document identities and revisions. A host serving personalized HTML must also account for its authorization policy, renderer and response headers in its cache.

An adapter can implement `readPublishedBatch(ids, releaseRevision)` to read the selected documents from one verified release. The view supplies the authorized IDs, then checks the ID and revision of every result. The file and SQLite adapters use one release-manifest read for the batch. Adapters with only `readPublished` support the same view through single-document reads.

## Place a query in an application

`resolveQueryView` from `@docs-sdk-dev/core/collection` accepts a placement ID, an optional host route, a typed collection query and a function mapping each selected record to its title and link. Its selection retains each record's variant, revision and provenance. Render its navigation with your router or pass its content to `projectContent` for HTML and Markdown. The blog example uses the same selection for its archive, article routes and RSS feed.

For a document or fragment tree, pass its entity identity, placement ID and context to `composeView`. Set `factRevision` to require a particular root fact. The result records reads from nested fragments and custom projections. Use `affectedViews` for composed documents. Re-run a collection query against the next set of records and compare selections with `diffCollectionViews` to detect new matches.

For static output, select records from the publication being built. A request-time host supplies only records the current reader can access and keeps the result within that request.

### Authenticated JSON snapshots

Declare an HTTP JSON export in `docs.sources.json`. The optional `bearerEnv` names a variable available to the sync process.

```json
{"schemaVersion":1,"sources":{"articles":{"kind":"http-json","url":"https://cms.example.com/exports/articles","bearerEnv":"DOCS_CMS_BEARER"}}}
```

Run `docs sources sync articles` to capture the endpoint’s UTF-8 JSON response and write `articles.http-lock.json`. Commit the lock with the configuration. A source adapter can read `sources/articles/snapshot.json` from its source context. Builds verify and read those bytes offline. On a fresh checkout, `docs sources restore articles` retrieves the pinned bytes and fails if the endpoint has changed. A warm restore verifies the existing cache. Sync accepts up to 16 MiB per snapshot over HTTPS or loopback HTTP. The lock records the credential-free URL and digest. Re-sync to review a new revision.

Run `docs sources inspect` in a trusted project to capture adapter receipts for one build. Each receipt identifies the source scope and consuming collections, file revisions, missing probes, glob membership and output record revisions. When an adapter reads the whole captured file list, the receipt includes its inventory digest. Input values and record bodies stay out of this local report. The outer snapshot revision identifies the captured project. Multiple placements of the same configured instance share one extraction during the build.

A paginated HTTP JSON source can declare `pagination: {items: "articles", next: "nextCursor", parameter: "after"}`. Synchronization follows opaque cursors against the original endpoint, records the digest of each response and exposes one array in the snapshot. A repeated cursor, failed response or batch timeout leaves the previous lock intact.

### Locked CMS sources

`notionBlocks({ file, id, title })`, `sanityDocuments({ file })` and `contentfulEntries({ file })` are optional adapters exported by `@docs-sdk-dev/core/sources`. Register the source directly, or use it in a collection or a View. A captured body publishes as native content. Sanity and Contentful rows without a body stay queryable as facts. Use `output: "facts"` to keep a captured body out of the page list, or bind `cmsTemplate()` to generate sections explicitly. A pinned Notion block list, Sanity GROQ response or Contentful Delivery entry collection can become Reader documents with source provenance and a queryable `cms:<scope>/<id>` fact. The fact includes the upstream fields returned for that record. Select public fields at synchronization time. The adapters also accept tracked local JSON snapshots.

The HTTP declaration accepts a `request` with `kind: "notion"` and a Notion API `version`, `kind: "sanity"` and a `groq` query, or `kind: "contentful"` with a `contentType` and optional `locale`. Only explicit source synchronization makes authenticated requests. Notion supports cursor pagination for direct leaf blocks. Sanity accepts Portable Text paragraphs and headings. Contentful expects one complete page of entries in a resolved locale. Unsupported rich-text nodes produce diagnostics identifying the field in the captured snapshot. See the source configurations and supported node types in the repository's `examples/cms` project.

## Publish a Notion page tree or data source

Use the producer-side `notion` adapter for direct documents. A page root follows child pages and their nested blocks. A data source root queries its member pages using the Notion API version `2025-09-03`. Both paths follow cursors to completion and publish portable content. The default document ID is the upstream page UUID without hyphens, so renaming the page preserves its identity and route.

```ts
import { notion } from "@docs-sdk-dev/cli/notion"
import { defineCollection } from "@docs-sdk-dev/core/authoring"

const connection = notion.connect({ token: () => process.env.NOTION_TOKEN })
const policy = {
  audience: "public",
  revision: "public-v2",
  page: (page: Readonly<Record<string, unknown>>) =>
    ["2f8b2fedad0c44c190292ee06346ea81", "b5850fabb786439da452e3dbcc585d66"]
      .includes(String(page.id).replaceAll("-", "")),
}
const handbook = notion({
  root: { page: "2f8b2fedad0c44c190292ee06346ea81" },
  connection,
  policy,
})
const releases = notion({
  root: { dataSource: "9710cd1863bf44d284a3233df51d26a3" },
  connection,
  policy,
  properties: { status: "Status", date: "Release date" },
})
export default {
  collections: [
    defineCollection({ id: "handbook", from: handbook }),
    defineCollection({ id: "releases", from: releases, where: { status: "Stable" }, sortBy: "date" }),
  ],
}
```

For one root you can pass `token` directly. Select one page or data source ID per source. For a legacy database, retrieve its concrete data source ID first. Use `sourceId` to name multiple differently mapped instances of the same root and audience. An optional `documentId(page)` can map a permanent upstream ID to a project identifier. Change the presentation route separately with `slug(page)`.

A build performs a fresh scan. Set a publication policy for each audience. With no policy the audience is the integration itself, and all pages it can read below the chosen root are eligible. A page predicate receives the upstream metadata before body extraction. A block predicate can remove a subtree. Mentions and relation properties export targets only when the scan has admitted the target page. Explicit property mappings publish status, select, date start, scalar, rich text, title or relation fields. The `cms:<scope>/<id>` fact records admitted block IDs and zero-based nested positions. An unsupported block retains its text or a readable type label and a located projection warning.

To publish static attachments, allow their exact HTTPS origins in `policy.assetOrigins`. The build downloads those bytes without forwarding the Notion token, emits a content-addressed file and replaces the temporary URL. Supported types are PNG, JPEG, GIF, WebP, MP3, MP4 and PDF, up to 32 MiB per file. Other attachments can use a trusted host's `policy.assetProxy({page, block})` URL. That host is responsible for viewer authentication and grant checks. Without either option readers see the caption and the CMS fact records the omission.

Failed network scans and invalid or repeated cursors abort the build and preserve the active revision. A fresh authoritative access denial excludes the affected page and its children. An invalid connection token excludes the entire root. Trigger another build on access changes and replace the published revision. Serve private publications behind an audience-aware host and retire access to previous revisions there. A copy already downloaded by a reader stays in that reader's possession.

For explicit server refreshes, await `notion.scan(options)`. Persist its JSON only after success in storage restricted to that audience. To build offline, use `notion.pinned(snapshot, { revision, audience, policyRevision })` with an independently selected pin and current grant version. Rotate the grant version and require a new authorized scan after a revocation. Ordinary independent Readers consume the sealed publication with no Notion adapter, network request or credential.

The adapter's request and file formats follow the [Notion data source query](https://developers.notion.com/reference/query-a-data-source), [block children](https://developers.notion.com/reference/get-block-children), and [file object](https://developers.notion.com/reference/file-object) references.

## Install owned source from a registry

A named, versioned catalog can declare a component, theme, layout, source, extension, example, contract or skill under `docsSdkRegistry`. Each source entry declares `kind`, a local `source`, a project-relative `target`, and optional dependency package names. Templates can also use a declarative definition with copy or package mode.

For example, install a source module under `content/sources/articles.source.ts` for automatic discovery, or copy an extension to `content/extensions/articles.ts` and explicitly import it in the project config. Skills can target `skills/<name>/SKILL.md`. Run `docs registry preview <name> --registry vendor/catalog.json` to inspect the target, bytes, dependencies and review digest. Apply that digest with `docs registry apply <name> --registry vendor/catalog.json --review <digest>`. The same commands accept an installed package with `--package`. A locally edited copy produces a conflict on the next upgrade.

To consume the resource from the package, use its normal package import and review a binding with `docs add source <name> --package <package> --mode package`. Apply the reported digest with `--apply <review>` and commit the generated file under `content/.docs-sdk-registry/`. The binding records the owner, package version, catalog entry and reviewed source for future diffs. Builds check the installed entry before loading project code. After changing the installed version, run `docs upgrade source <name> --package <package> --mode package` to review the source and dependency changes and apply the new digest. The package manager's lockfile records transitive dependencies.
