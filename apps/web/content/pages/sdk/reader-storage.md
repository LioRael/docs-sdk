---
dimensions: { locale: en }
description: "Read artifacts from Node, offline storage or a browser by supplying byte access and an independent revision."
---

# Open a Reader from another host

A pinned Reader needs two operations: read bytes at an artifact path and compute their SHA-256. Retain the expected inventory digest when publishing. Use that digest when opening a specific revision later. A mismatch is a verification failure.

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
        return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
      },
    },
  })
}
```

Pass a trusted directory URL ending in `/`. The server must allow the host origin to fetch inventory and artifact files when cross-origin. Choose an origin with access appropriate to the audience, and keep credentials out of the published content. Read through the Reader rather than bypassing its artifact checks.

## Select an adapter

The [Node adapter](/reference/api/reader-node/) discovers package modules relative to the actual importer. The [offline SQLite example](https://github.com/LioRael/docs-sdk/tree/main/examples/react) stages verified artifacts against a revision and only exposes a complete publication. For a database or object store, isolate the artifact namespace by revision and retain old revisions when consumers pin them.

Use the [Reader guide](/sdk/reader/#compose-a-reading-list-and-inspect-its-evidence) to read or compose documents after opening the publication. In a protected host, open the publication view authorized for the request before building navigation, query results or Markdown delivery.
