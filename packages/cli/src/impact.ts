import { readFile, realpath } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSemanticIndex, DocsError, type Manifest } from "@docs-sdk-dev/core"
import { analyzeImpact, createSemanticLoader, diffSemanticIndexes, type FileChange, type SourceIndex } from "@docs-sdk-dev/core/reader"
import { capture, digest, loadProject, project } from "./project.js"

/**
 * Compare the project with the snapshot of the published build and explain which documents the differences affect.
 * The baseline is the host's record of the last local build; a build made elsewhere has none and is refused rather
 * than compared against a guess.
 *
 * `semantic` mode (the default) compiles the current project and compares it with the published semantic index fact by
 * fact, so an edit to one operation in a spec reports only that operation's page, and effects that file attribution
 * cannot see (a helper the project imports) are found. Rendering-only inputs (stylesheet, toolchain) and navigation
 * changes still recommend rebuilding all pages. `files` mode is the attribution-only analysis; semantic mode falls back
 * to it, saying why, when the project does not compile.
 */
export async function impact(root: string, options: { mode?: "semantic" | "files" } = {}) {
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
  const roles = manifest.snapshot.roles
  const base = { baseline: { snapshot: baseline.revision, buildRevision: manifest.buildRevision }, current: current.revision }
  const files = async (fallback?: unknown) => ({ ...base, mode: "files" as const, ...(fallback ? { fallback } : {}),
    ...await analyzeImpact({ changes, sources, roles, semantic }), shardsRead: semantic.loaded().length })
  if (options.mode === "files") return files()
  if (!changes.length) return { ...base, mode: "semantic" as const, coverage: "complete" as const, recommendation: "none" as const,
    changes: [], documents: [], entities: {}, navigation: false, shardsRead: 0 }

  let after
  try {
    const { index, diagnostics } = buildSemanticIndex(await project(current, await loadProject(root, current)).compile(), { digest })
    if (diagnostics.length) throw new DocsError(diagnostics[0]!.code, diagnostics[0]!.message, { source: diagnostics[0]!.source })
    after = index
  } catch (error) {
    return files({ reason: "The current project does not compile, so impact is attributed by file.",
      diagnostic: error instanceof DocsError ? error.diagnostic() : { code: "DOCS_COMMAND_FAILED", message: String(error) } })
  }
  const diff = diffSemanticIndexes(await semantic.loadAll(), after, changes.map(change => change.path))
  const role = (path: string) => Object.hasOwn(roles, path) ? roles[path] : undefined
  // Facts are compared exactly; only output the semantic model does not describe (styles, renderer) is attributed by role.
  const rendering = changes.some(change => ["toolchain", "projection"].includes(role(change.path) ?? ""))
  const touched = new Set([...diff.documents.flatMap(document => document.causes),
    ...Object.values(diff.entities).flat().flatMap(entity => entity.causes)])
  return { ...base, mode: "semantic" as const, coverage: "complete" as const,
    recommendation: rendering || diff.navigation ? "rebuild-all" as const : diff.documents.length ? "rebuild-affected" as const : "none" as const,
    changes: changes.sort((left, right) => left.path < right.path ? -1 : 1).map(change => ({ ...change,
      attribution: role(change.path) ?? (touched.has(change.path) ? "dependants" : "no-semantic-change") })),
    ...diff, shardsRead: semantic.loaded().length }
}
