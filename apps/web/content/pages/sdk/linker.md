---
dimensions: { locale: en }
description: "Resolve installed documentation, check integration locks and compare exports before a dependency update."
---

# Resolve installed documentation with Linker

Linker resolves the imports declared by an installed documentation module. Start from the directory that imports the software. Applications in the same repository can have different versions of an installed dependency.

```ts
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"
import { resolveModuleImports } from "@docs-sdk-dev/linker"

export async function openBackupGuide(fromDirectory: string) {
  const publication = await discoverDocumentation(fromDirectory, "@acme/backup")
  if (publication.status !== "opened") return publication
  const linked = await resolveModuleImports(publication)
  if (linked.status !== "exact") return linked
  return publication.readExport("setup", { locale: "en" })
}
```

Use `docs context --package @acme/backup --export setup --from apps/web` to read the same named export from a consumer project.

## Publish an interface

Use [a documentation module](/sdk/publication/) to name public page, section or fact exports. The software manifest points to its embedded, sidecar or remote documentation. An import can require a package version and named exports. A workspace mount can give imported documents local placement. It retains the source's published identity and records the selected revision.

Keep the installation and publication pins together. For remote data, grant an explicit base URL and verify the published inventory. Discovery of a provider does not grant remote access.

## Compare an upgrade

Call `reviewDocumentationUpgrade` from `@docs-sdk-dev/linker/upgrade` with explicit before and after consumer directories, software versions and inventory digests to inspect exports, fact changes and documentation impact. Pass the requested context and migration or example exports where applicable.

A removed edition may be an upgrade finding even when the requested locale still works. Keep baseline and candidate installations separate until the review finishes. If results include a version conflict or missing export, inspect those gaps before changing local pins.

## Pin documentation dependencies [#pin-documentation-dependencies]

Keep a documentation lock when an application depends on particular installed publications or overlay results. Capture it from the same package directory that resolves the software. Check the stored lock in CI using the package selection from the host's trusted configuration.

```ts
import { captureDocumentationLock, verifyDocumentationLock } from "@docs-sdk-dev/linker/lock"

const selection = { packages: ["@acme/backup"] }
const captured = await captureDocumentationLock(process.cwd(), selection)
if (captured.status !== "locked") throw new Error(JSON.stringify(captured.gaps))
const review = await verifyDocumentationLock(process.cwd(), captured.lock, selection)
if (review.status !== "verified") throw new Error(JSON.stringify(review))
```

This checks the just-captured lock. For subsequent runs, persist `captured.lock` as JSON and load the reviewed file as the second argument to `verifyDocumentationLock`. A `stale` result lists changed fields. An `unresolved` result lists missing or incompatible inputs. For an overlay, pass the freshly composed receipt in `selection.overlays` so a change in its upstream or included content is visible to verification.
