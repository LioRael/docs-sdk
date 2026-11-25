# Docs SDK Core

`@docs-sdk-dev/core` defines templates and collections, compiles them to framework-independent documents, and generates Markdown and Manifest artifacts. It ships ESM with TypeScript declarations.

To consume an existing build, import the standalone reader and supply the manifest and an artifact loader:

```ts
import { createReader } from "@docs-sdk-dev/core/reader"

const reader = createReader(manifest, readText)
const section = await reader.read({ scope: "components", id: "button", dimensions: {} }, "props")
```

A read loads the selected artifact. A missing edition or section returns `null`. `reader.resolve(identity)` explains a miss as `not-found` or `unsupported-context` with the editions that exist.

The same entry provides `createSemanticLoader(manifest.semantic, readText)` for the build's sharded semantic index (entities, context variants, relations and trace, loading only the shards a query reaches), `createSemanticReader(index)` for a complete in-memory index, and `buildNavigation(documents, current)`, which groups documents by scope, lists each document once in the reader's closest edition, and returns the current document's editions. `analyzeImpact({ changes, sources, roles, semantic })` explains which documents, sections and entities a set of file changes affects, using the build's `dependencies.json`. `checkContracts(index, reader, options)` evaluates documentation contracts (built-ins or your own) and returns findings with source evidence.
