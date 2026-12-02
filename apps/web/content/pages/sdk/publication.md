---
description: "Export a portable publication, declare its public documents, and resolve them from a consumer."
---

# Publish documentation as a dependency

The module and package-resolution workflow below uses the source distribution. For registry 0.3.0, publish the Site output and open it through `@docs-sdk-dev/core/reader`.

A package can ship a document interface without shipping its website. Expose named exports in `content/documentation.module.ts` so consumers can refer to a supported entry even after its internal files move.

```ts
import { defineModule, doc } from "@docs-sdk-dev/core/authoring"

export default defineModule({
  exports: { installation: doc("cli/install") },
})
```

Run `docs module publish` from the producer project and retain the reported revision. Wire the package's documentation declaration to the version and artifacts it actually distributes. Verify it from a separate, installed consumer. Workspace access alone can hide missing files in the npm tarball.

## Select delivery targets

For a portable build, choose Markdown and semantic output in `docs.config.ts`.

```ts
import { defineConfig, definePublication, publish } from "@docs-sdk-dev/cli/config"

export default defineConfig({
  publication: definePublication({
    targets: [publish.markdown(), publish.semantic()],
  }),
})
```

Add `publish.search()` for a searchable portable publication. The artifact inventory, manifest, dependency records and contract results travel with the content. A full Site build also emits HTML and web assets.

## Resolve a package export

From the consumer, use `docs context --package <name> --export installation`. Resolve from the directory that imports the package, especially in a monorepo with multiple versions. Missing documentation, a conflicting software version and an unknown export are different conditions. For multi-package integrations, the [Linker](/reference/api/linker/) resolves public promises and can compare the resulting locks before an upgrade.
