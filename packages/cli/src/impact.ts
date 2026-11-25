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
export async function impact(root: string, options: { mode?: "semantic" | "files"; against?: string } = {}) {
  if (options.against && options.mode === "files")
    throw new DocsError("DOCS_OPERATION_INPUT", "File attribution needs the local build's file map; use semantic mode with against.", { field: "input.mode" })
  const directory = await realpath(resolve(root, options.against ?? "dist/site")).catch(() => {
    throw new DocsError("DOCS_BUILD_MISSING", options.against ? `No build at ${options.against}.` : "Build the project before analyzing impact.")
  })
  const manifest = JSON.parse(await readFile(resolve(directory, "manifest.json"), "utf8").catch(() => {
    throw new DocsError("DOCS_BUILD_MISSING", `No manifest.json in ${options.against ?? "dist/site"}.`)
  })) as Manifest
  if (!manifest.snapshot || !manifest.dependencies || manifest.semantic?.schemaVersion !== 2)
    throw new DocsError("DOCS_SNAPSHOT_MISSING", "This build records no snapshot or dependencies. Rebuild with this version.")
  const sources = JSON.parse(await readFile(resolve(directory, manifest.dependencies.path), "utf8")) as SourceIndex
  const current = await capture(root)
  const changes: FileChange[] = []
  let baseline: { revision: string; buildRevision?: string; directory?: string }
  let unchecked: string[] = []
  if (options.against) {
    // Another build (a base branch in CI) publishes its source revisions and lockfile revision, not its file map, so
    // file changes come from those records and everything else is reported as unchecked rather than assumed unchanged.
    for (const [path, entry] of Object.entries(sources.sources)) {
      if (!entry.revisions.length || path.startsWith("@")) continue
      const file = current.files.get(path)
      if (!file) changes.push({ path, change: "removed" })
      else if (!entry.revisions.includes(file.revision)) changes.push({ path, change: "modified" })
    }
    const lockfile = current.files.has("bun.lock") ? "bun.lock" : "package-lock.json"
    if (manifest.snapshot.toolchain && current.files.get(lockfile)?.revision !== manifest.snapshot.toolchain)
      changes.push({ path: lockfile, change: "modified" })
    unchecked = Object.entries(manifest.snapshot.roles).filter(([, role]) => role === "projection").map(([path]) => path)
    baseline = { revision: manifest.snapshot.revision, buildRevision: manifest.buildRevision, directory: options.against }
  } else {
    const local = await readFile(resolve(root, ".docs-sdk/snapshot.json"), "utf8")
      .then(text => JSON.parse(text) as { revision: string; buildRevision: string; files: Record<string, string> }, () => null)
    if (!local || local.revision !== manifest.snapshot.revision)
      throw new DocsError("DOCS_SNAPSHOT_MISSING", "No local record of the published build's inputs. Run docs build here, or pass against.")
    for (const [path, file] of current.files) {
      const before = local.files[path]
      if (before === undefined) changes.push({ path, change: "added" })
      else if (before !== file.revision) changes.push({ path, change: "modified" })
    }
    for (const path of Object.keys(local.files)) if (!current.files.has(path)) changes.push({ path, change: "removed" })
    baseline = { revision: local.revision, buildRevision: manifest.buildRevision }
  }
  const semantic = createSemanticLoader(manifest.semantic, file => readFile(resolve(directory, file), "utf8"))
  const roles = manifest.snapshot.roles
  const base = { baseline: { snapshot: baseline.revision, buildRevision: manifest.buildRevision,
    ...(baseline.directory ? { directory: baseline.directory } : {}) }, current: current.revision,
    ...(options.against ? { unchecked: [...unchecked, "files the baseline build did not record as sources"] } : {}) }
  const files = async (fallback?: unknown) => ({ ...base, mode: "files" as const, ...(fallback ? { fallback } : {}),
    ...await analyzeImpact({ changes, sources, roles, semantic }), shardsRead: semantic.loaded().length })
  if (options.mode === "files") return files()
  if (!changes.length && !options.against) return { ...base, mode: "semantic" as const, coverage: "complete" as const, recommendation: "none" as const,
    changes: [], documents: [], entities: {}, navigation: false, shardsRead: 0 }

  let after
  try {
    const { index, diagnostics } = buildSemanticIndex(await project(current, await loadProject(root, current)).compile(), { digest })
    if (diagnostics.length) throw new DocsError(diagnostics[0]!.code, diagnostics[0]!.message, { source: diagnostics[0]!.source })
    after = index
  } catch (error) {
    if (options.against) throw error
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
