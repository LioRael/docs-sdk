# Docs SDK Reader

Read immutable documentation publications in Node, browsers or embedded applications. The default entry point has zero install dependencies. The host supplies bytes and SHA-256 and controls which publications are accessible.

```js
import { openPinnedReader, createSemanticLoader } from "@docs-sdk-dev/reader"

const publication = await openPinnedReader(expectedInventorySha256, host)
const identity = { scope: "guide", id: "setup", dimensions: { version: "v2" } }
const section = await publication.reader.read(identity, "body", "install")
const facts = createSemanticLoader(publication.manifest.semantic, publication.readText)
const component = await facts.resolve("component:components/button", identity.dimensions)
```

Document lookup reads the verified manifest. Section and heading reads fetch only that section's Markdown. Modern manifests include the exact heading ranges. The Core compatibility entry point supplies the Markdown grammar for heading reads against older manifests. Both readers can read entire documents and sections in historical publications.

Import `composeView` from `@docs-sdk-dev/reader/composition` to resolve fragment includes, slots and fact pins against a semantic reader. The returned portable blocks and dependency receipts can be consumed directly by the host.
