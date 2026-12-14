---
dimensions: { locale: en }
description: "Read artifacts from Node, offline storage or a browser by supplying byte access and an independent revision."
---

# Pin a Reader to a published inventory digest

To open a Reader with a fixed artifact inventory hash, call `openDocs({ revision: inventoryRevision, host })` from `@docs-sdk-dev/reader`. For an immutable documentation release, pass the expected SHA-256 inventory checksum saved at publishing time. This verifies artifacts already on HTTP or object storage; it does not republish them. The host supplies `readBytes` and `sha256`; the Reader rejects a mismatch.

## Serve over HTTP

```ts
import { openDocs } from "@docs-sdk-dev/reader"

export function openMirror(baseUrl: URL, inventoryRevision: string) {
  return openDocs({
    revision: inventoryRevision,
    host: {
      async readBytes(path) {
        const response = await fetch(new URL(path, baseUrl), { redirect: "error" })
        if (!response.ok) throw new Error("Artifact request failed: " + response.status)
        return new Uint8Array(await response.arrayBuffer())
      },
      async sha256(bytes) {
        const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes))
        return Array.from(new Uint8Array(digest), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join("")
      },
    },
  })
}
```

Pass a trusted directory URL ending in `/`. The server must allow the host origin to fetch inventory and artifact files when cross-origin. Choose an origin with access appropriate to the audience, and keep credentials out of the published content. Read through the Reader rather than bypassing its artifact checks.

## Select an adapter

The [Node adapter](/reference/api/reader-node/) discovers package modules relative to the actual importer. The [offline SQLite example](https://github.com/LioRael/docs-sdk/tree/main/examples/react) stages verified artifacts against a revision and only exposes a complete publication. For a database or object store, isolate the artifact namespace by revision and retain old revisions when consumers pin them.

Use the [Reader guide](/sdk/reader/#compose-a-reading-list-and-inspect-its-evidence) to read or compose documents after opening the publication. In a protected host, open the publication view authorized for the request before building navigation, query results or Markdown delivery.

## Edit drafts and publish a release [#edit-drafts]

Use a `ContentStore` to keep editable history for an editor. Its `read(id, revision?)` returns the current draft when no revision is supplied and reads historical content when pinned. Its `commit` compares the expected revision and writes atomically. Pass `null` only when creating a previously absent record.

```ts
import { createHash } from "node:crypto"
import { createEditSession, createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import { verifyStoreCapabilities } from "@docs-sdk-dev/core/testing"

const create = () =>
  createMemoryContentStore((text) => createHash("sha256").update(text).digest("hex"))
const store = create()
const base = await store.commit("guide/returns", null, {
  format: "markdown",
  source: "Thirty days.",
})
const session = createEditSession(base, store)
session.apply([{ type: "source.replace", start: 0, end: 6, expected: "Thirty", text: "Sixty" }])
console.log(session.review().diff)
const draft = await session.commit()

const live = await store.release()
await store.publish(live?.revision ?? null, { [draft.id]: draft.revision })
console.log(await verifyStoreCapabilities(create))
```

`apply` checks the expected source text before changing the working copy. Use `preview` to render that copy and `review` to inspect the diff before committing. A stale commit leaves the working copy available for review against the latest draft. Use `commitBatch` only on an adapter that offers atomic multi-document writes.

A `PublicationStore` adds a live release pointer. Publishing compares the expected live release and the selected draft revisions, then exposes exactly those documents. Draft writes remain private until published. Pin a historical release with `readPublished(id, release)`, use `createPublishedView` to expose a host-authorized set, and use `rollback` to move the live pointer while leaving drafts intact.

## Verify a storage adapter [#verify-store-adapter]

Run `verifyStoreCapabilities` with a factory returning an empty, disposable store each time. It checks draft conflicts and historical reads, then exercises atomic batches and release behavior when those capabilities exist. The fixture owner cleans up after verification. The memory adapter is useful for tests and prototypes. Run the same checks on your durable adapter and exercise restart recovery in the host. [Editor example](https://github.com/LioRael/docs-sdk/tree/main/examples/editor)
