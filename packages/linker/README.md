# Docs SDK Linker

Resolve the named imports declared by a documentation module using the consumer's actual installed packages. Linker validates version constraints, public exports and pinned inventories for the publications it opens.

```js
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"
import { resolveModuleImports } from "@docs-sdk-dev/linker"

const publication = await discoverDocumentation(process.cwd(), "router")
if (publication.status === "opened") {
  const imports = await resolveModuleImports(publication)
  if (imports.status === "exact") console.log(imports.receipt)
}
```

From `@docs-sdk-dev/linker/lock`, use `captureDocumentationLock(directory, { packages, overlays }, options)` and `verifyDocumentationLock` to pin and review a consumer's publications and named overlay receipts. Older lock files may contain an extra integration field. Re-capture the lock to remove it.

Use `reviewDocumentationUpgrade` from `@docs-sdk-dev/linker/upgrade` to compare two documented installations with explicit publication pins.
