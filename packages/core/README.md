# Docs SDK Core

`@docs-sdk-dev/core` defines templates and collections, compiles them to framework-independent documents, and generates Markdown and Manifest artifacts. It ships ESM with TypeScript declarations.

To consume an existing build, import the standalone reader and supply the manifest and an artifact loader:

```ts
import { createReader } from "@docs-sdk-dev/core/reader"

const reader = createReader(manifest, readText)
const section = await reader.read({ scope: "components", id: "button", dimensions: {} }, "props")
```

A read loads the selected artifact. A missing edition or section returns `null`.
