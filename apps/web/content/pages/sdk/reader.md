---
dimensions: { locale: en }
description: "Open documentation with a byte reader, select an edition, and retrieve a section without a UI."
---

# Read a pinned publication

Use `openDocs` from `@docs-sdk-dev/reader` to open a publication. To check the installed entry points, see [package compatibility](/reference/compatibility/). The host supplies file access and SHA-256. In Node, use a publication directory and the inventory revision recorded at build or deployment time.

```ts twoslash
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { openDocs } from "@docs-sdk-dev/reader"

export async function readInstallGuide(directory: string, inventoryRevision: string) {
  const docs = await openDocs({
    revision: inventoryRevision,
    host: {
      readBytes: (path) => readFile(join(directory, path)),
      sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    },
  })
  const result = await docs
    .withContext({ locale: "en" })
    .read("get-started/installation", { section: "body" })
  if (result.status === "exact") return result.value.markdown
  throw new Error("Install guide unavailable: " + result.status)
}
```

The example reads one section. Omit the second argument to `read` for the whole page. Use `compose` to read several references against the same publication. To consume a package's declared documentation dependency in Node, use `openPackageDocs` from the [Node adapter](/reference/api/reader-node/) and branch on the returned status.

A browser host can fetch the bytes and supply Web Crypto for hashing. Pin the inventory revision independently of the files being fetched. A hash obtained from the very response it is meant to authenticate cannot establish its origin.

## Compose a reading list and inspect its evidence

The following script runs against this manual's publication. Save it as `inspect.mts` in a project with the standalone Reader and a TypeScript runner. Pass the published directory and the inventory revision returned by its build. Both reads then describe the same release.

```ts twoslash
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { openDocs } from "@docs-sdk-dev/reader"

const [directory, revision] = process.argv.slice(2)
if (!directory || !revision) throw new Error("Usage: inspect.mts <directory> <inventory-revision>")
const docs = await openDocs({
  revision,
  host: {
    readBytes: (path) => readFile(join(directory, path)),
    sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
  },
})
const guides = await docs.compose(["sdk/identity", "sdk/reader"])
for (const guide of guides) {
  if (guide.status !== "exact") throw new Error("Guide unavailable: " + guide.status)
  console.log(guide.identity, guide.value.markdown)
}

const exports = await docs.entities("symbol", (_data, id) => id, "reference/reader/")
for (const entry of exports) {
  for (const evidence of entry.provenance ?? []) {
    console.log(entry.id, evidence.source, evidence.range?.start, evidence.revision)
  }
}
```

Run `npx tsx inspect.mts dist/site <inventory-revision>`. The reading list preserves the requested order. The query limits the symbol scan to the Reader entry; each row identifies the declaration and source revision behind it. A source location explains where a declaration came from. It does not establish that a particular example ran against those bytes.

## Handle resolution outcomes

Use `withContext` to scope queries and reads without reopening the pinned data. `read` returns `exact`, `fallback`, `missing`, `unavailable`, or `ambiguous`. An unavailable request gives available edition information. If the product permits a different locale, pass an explicit fallback or honor its published edition policy and display the result as a fallback.

Use the lower-level Reader when you need published document entries, headings or exact edition metadata before loading a body. Use the publication's [navigation and outline data](/site/navigation/) when presenting the result in a host-owned shell. Text search returns an empty list when the publication has no search target, while a missing named facts Collection is a diagnosed query error. Use `collection` for a curated set of fact members and `entities` for a broader type and subject scan.

## Fill a published slot with team content [#compose-overlays]

Use an overlay when an upstream document defines a slot and your host needs to insert separately owned content. For example, resolve an upstream fragment with an `example` slot and a team's sandbox guide as two exact public exports. Pass both to `composePublishedOverlays` from `@docs-sdk-dev/reader/composition`.

```ts
import type { ReadDocumentExport } from "@docs-sdk-dev/reader"
import { composePublishedOverlays } from "@docs-sdk-dev/reader/composition"

type Export = Extract<ReadDocumentExport, { status: "exact" }>

export function composePortal(
  upstream: Export,
  sandboxGuide: Export,
  upstreamFactRevision: string,
) {
  const result = composePublishedOverlays({ id: "developer-portal", context: {} }, upstream, [
    {
      owner: "developer-support",
      slot: "example",
      priority: 1,
      upstreamFactRevision,
      content: sandboxGuide,
    },
  ])
  if (result.status === "blocked") throw new Error(JSON.stringify(result.diagnostics))
  return result
}
```

Here `upstream` and `sandboxGuide` are exact module export results. Take `upstreamFactRevision` from the upstream fragment you reviewed and retain it with the overlay. The upstream slot supplies its fallback when no overlay is selected. A stale revision, missing slot, or tie at the highest priority blocks composition. Preserve the returned receipt to track both publications and transitive dependencies in a [documentation lock](/sdk/linker/#pin-documentation-dependencies).
