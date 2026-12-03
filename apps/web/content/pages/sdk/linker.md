---
dimensions: { locale: en }
description: "Resolve documentation against installed dependencies, inspect integration gaps and compare upgrade locks."
---

# Resolve installed documentation with Linker

Use Linker to choose a guide for software that is already installed. A recipe names an intent, a guide export, and the package versions and exports it requires. The consumer chooses which providers can supply recipes.

```ts
import { resolveIntegration } from "@docs-sdk-dev/linker"

export async function findSetup(fromDirectory: string) {
  const result = await resolveIntegration(fromDirectory, "configure-usb-backups", {
    providers: ["@acme/backup-guide"],
    context: { locale: "en" },
  })
  if (result.status === "exact") {
    return { markdown: result.guide.value.markdown, lock: result.lock }
  }
  if (result.status === "ambiguous") {
    throw new Error("Choose a guide from " + result.candidates.map((item) => item.provider).join(", "))
  }
  throw new Error(result.gaps.map((gap) => gap.package + ": " + gap.reason).join("\n"))
}
```

Here `@acme/backup-guide` stands for an installed provider whose `docsSdkIntegrations` manifest entry offers this intent. Run from the package that imports the software. Two applications in one repository can resolve the same recipe against different installed versions.

## Publish an interface

Use [a documentation module](/sdk/publication/) to name public page, section or fact exports. The software manifest points to its embedded, sidecar or remote documentation. An import can require a package version and named exports. A workspace mount can give imported documents local placement. It retains the source's published identity and records the selected revision.

Keep the installation and publication pins together. For remote data, grant an explicit base URL and verify the published inventory. Discovery of a provider does not grant remote access.

## Compare an upgrade

Call `compareIntegrationLocks(previous, candidate)` to review what a selected recipe would change. Call `reviewDocumentationUpgrade` from `@docs-sdk-dev/linker/upgrade` with explicit before and after consumer directories, software versions and inventory digests to inspect exports, fact changes and documentation impact. Pass the requested context and migration or example exports where applicable.

A removed edition may be an upgrade finding even when the requested locale still works. Keep baseline and candidate installations separate until the review finishes. If results include a version conflict, missing export or ambiguous recipe, inspect those gaps before changing local pins.
