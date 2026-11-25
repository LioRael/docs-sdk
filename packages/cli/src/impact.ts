import { readFile, realpath } from "node:fs/promises"
import { resolve } from "node:path"
import { DocsError, type Manifest } from "@docs-sdk-dev/core"
import { analyzeImpact, createSemanticLoader, type FileChange, type SourceIndex } from "@docs-sdk-dev/core/reader"
import { capture } from "./project.js"

/**
 * Compare the project with the snapshot of the published build and explain which documents the differences affect.
 * The baseline is the host's record of the last local build; a build made elsewhere has none and is refused rather
 * than compared against a guess.
 */
export async function impact(root: string) {
  const directory = await realpath(resolve(root, "dist/site")).catch(() => {
    throw new DocsError("DOCS_BUILD_MISSING", "Build the project before analyzing impact.")
  })
  const manifest = JSON.parse(await readFile(resolve(directory, "manifest.json"), "utf8")) as Manifest
  const baseline = await readFile(resolve(root, ".docs-sdk/snapshot.json"), "utf8")
    .then(text => JSON.parse(text) as { revision: string; buildRevision: string; files: Record<string, string> }, () => null)
  if (!manifest.snapshot || !manifest.dependencies || manifest.semantic?.schemaVersion !== 2)
    throw new DocsError("DOCS_SNAPSHOT_MISSING", "This build records no snapshot or dependencies. Rebuild with this version.")
  if (!baseline || baseline.revision !== manifest.snapshot.revision)
    throw new DocsError("DOCS_SNAPSHOT_MISSING", "No local record of the published build's inputs. Run docs build here first.")

  const current = await capture(root)
  const changes: FileChange[] = []
  for (const [path, file] of current.files) {
    const before = baseline.files[path]
    if (before === undefined) changes.push({ path, change: "added" })
    else if (before !== file.revision) changes.push({ path, change: "modified" })
  }
  for (const path of Object.keys(baseline.files)) if (!current.files.has(path)) changes.push({ path, change: "removed" })

  const sources = JSON.parse(await readFile(resolve(directory, manifest.dependencies.path), "utf8")) as SourceIndex
  const semantic = createSemanticLoader(manifest.semantic, file => readFile(resolve(directory, file), "utf8"))
  const report = await analyzeImpact({ changes, sources, roles: manifest.snapshot.roles, semantic })
  return { baseline: { snapshot: baseline.revision, buildRevision: manifest.buildRevision }, current: current.revision,
    ...report, shardsRead: semantic.loaded().length }
}
