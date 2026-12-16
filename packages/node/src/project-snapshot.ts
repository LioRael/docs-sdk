import { lstat, mkdir, readFile, readdir, realpath, symlink, writeFile } from "node:fs/promises"
import { dirname, isAbsolute, relative, resolve, sep } from "node:path"
import { canonicalJson, DocsError, type Provenance } from "@docs-sdk-dev/core"
import { projectResourceFile } from "@docs-sdk-dev/core/resources"
import { digest } from "./digest.js"
import {
  ignoredInput,
  inputConfig,
  lockfiles,
  registryActivationHeader,
  snapshotSelection,
} from "./snapshot-inputs.js"
import type { SourceAccess } from "./source-access.js"
import { mountGitSources } from "./source-operations.js"

export function snapshotDigest(
  inputs: readonly (readonly string[])[],
  environmentRevision?: string,
) {
  return digest(JSON.stringify(environmentRevision ? [inputs, environmentRevision] : inputs))
}

const snapshotBatchSize = 16
const mountedInputs = new WeakSet<SnapshotFile>()

export async function capture(root: string, authorized?: SourceAccess) {
  const files = new Map<
    string,
    { text: string; revision: string; bytes?: () => Uint8Array; git?: Provenance["git"] }
  >()
  const publicAssets = new Map<string, Uint8Array>()
  const registryBindings = new Map<string, string>()
  const selection = await snapshotSelection(root)
  const names = selection?.environment
  const values = Object.create(null) as Record<string, string | null>
  for (const name of names ?? []) values[name] = process.env[name] ?? null
  const environment = names && {
    values: Object.freeze(values),
    revision: digest(canonicalJson(values)),
  }
  const pending: string[] = []
  async function readBatch() {
    const paths = pending.splice(0)
    const batch = await Promise.all(
      paths.map((path) =>
        path === inputConfig && selection ? selection.bytes : readFile(resolve(root, path)),
      ),
    )
    // Populate in traversal order regardless of when each read finishes. The order enters the revision hash.
    for (const [index, path] of paths.entries()) {
      const bytes = batch[index]!
      const revision = digest(bytes)
      if (path.startsWith("public/")) publicAssets.set(path, bytes)
      if (
        (path.startsWith("content/.docs-sdk-registry/") && path.endsWith(".package.json")) ||
        (path.startsWith("content/") &&
          projectResourceFile(path)?.kind === "extension" &&
          bytes.toString("utf8", 0, registryActivationHeader.length) === registryActivationHeader)
      )
        registryBindings.set(path, bytes.toString("utf8"))
      let text: string | undefined
      files.set(path, {
        get text() {
          return (text ??= bytes.toString("utf8"))
        },
        revision,
        bytes: () => new Uint8Array(bytes),
      })
    }
  }
  async function walk(directory: string) {
    const entries = await readdir(resolve(root, directory), { withFileTypes: true })
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (ignoredInput(entry.name)) continue
      const path = directory ? `${directory}/${entry.name}` : entry.name
      if (selection && !selection.includes(path)) continue
      if (entry.isDirectory()) await walk(path)
      else if (entry.isFile()) {
        pending.push(path)
        if (pending.length === snapshotBatchSize) await readBatch()
      } else
        throw new DocsError("DOCS_PLAN_INCOMPLETE", "Unsupported project file type.", {
          source: path,
        })
    }
  }
  await walk("")
  if (pending.length) await readBatch()
  if (registryBindings.size)
    await (await import("./registry-source.js")).checkPackageBindings(root, registryBindings)
  const localInputCount = files.size
  await mountGitSources(root, files, publicAssets, authorized)
  const entries = [...files]
  for (const [, file] of entries.slice(localInputCount)) mountedInputs.add(file)
  const inputs = entries.map(([path, file]) => [path, file.revision])
  const revision = snapshotDigest(inputs, environment?.revision)
  return { files, publicAssets, revision, ...(environment && { environment }) }
}

export function replaceSnapshotInput(
  snapshot: Snapshot,
  path: string,
  input: string | Uint8Array,
): Snapshot {
  return editSnapshotInputs(snapshot, [[path, input]])
}

function compareInputPaths(left: string, right: string) {
  const a = left.split("/")
  const b = right.split("/")
  const index = a.findIndex((part, offset) => part !== b[offset])
  if (index === -1 || b[index] === undefined) return a.length - b.length
  return a[index]! < b[index]! ? -1 : 1
}

/** Edit captured local bytes and give the candidate the same identity as a fresh capture. */
export function editSnapshotInputs(
  snapshot: Snapshot,
  edits: Iterable<readonly [string, string | Uint8Array | null]>,
): Snapshot {
  const local = new Map<string, SnapshotFile>()
  const mounted = new Map<string, SnapshotFile>()
  for (const [path, file] of snapshot.files)
    (mountedInputs.has(file) ? mounted : local).set(path, file)
  const publicAssets = new Map(snapshot.publicAssets)
  for (const [path, input] of edits) {
    if (mounted.has(path))
      throw new DocsError("DOCS_WRITE_CONFLICT", "Edit the owning source of a mounted input.", {
        source: path,
      })
    if (input === null) {
      local.delete(path)
      publicAssets.delete(path)
      continue
    }
    const bytes = typeof input === "string" ? Buffer.from(input, "utf8") : Buffer.from(input)
    const text = typeof input === "string" ? input : bytes.toString("utf8")
    local.set(path, { text, revision: digest(bytes), bytes: () => new Uint8Array(bytes) })
    if (path.startsWith("public/")) publicAssets.set(path, bytes)
  }
  const files = new Map([...[...local].sort(([a], [b]) => compareInputPaths(a, b)), ...mounted])
  return {
    ...snapshot,
    files,
    publicAssets,
    revision: snapshotDigest(
      [...files].map(([path, file]) => [path, file.revision]),
      snapshot.environment?.revision,
    ),
  }
}

/** Give filesystem-based module loaders the exact bytes from this snapshot. */
export async function materializeSnapshot(
  directory: string,
  snapshot: Snapshot,
  installedAt?: string,
) {
  const directories = new Map<string, Promise<unknown>>([[directory, Promise.resolve()]])
  const pending: Promise<void>[] = []
  async function writeBatch() {
    // Before propagating a failure, wait for all staged writes so the caller can safely remove the stage.
    const failed = (await Promise.allSettled(pending.splice(0))).find(
      (result) => result.status === "rejected",
    )
    if (failed) throw failed.reason
  }
  async function writeInput(path: string, file: SnapshotFile) {
    const target = resolve(directory, path)
    if (!target.startsWith(directory + sep))
      throw new DocsError("DOCS_SNAPSHOT_INPUT", "Expected a project-relative snapshot path.", {
        source: path,
      })
    const folder = dirname(target)
    let ready = directories.get(folder)
    if (!ready) directories.set(folder, (ready = mkdir(folder, { recursive: true })))
    await ready
    await writeFile(target, file.bytes?.() ?? file.text)
  }
  for (const [path, file] of snapshot.files) {
    pending.push(writeInput(path, file))
    if (pending.length === snapshotBatchSize) await writeBatch()
  }
  if (pending.length) await writeBatch()
  if (installedAt) {
    // A nested project module can resolve a different installed dependency than the root config.
    for (const folder of directories.keys()) {
      if (folder === directory) continue
      const parent = dirname(folder)
      if (!directories.has(parent)) directories.set(parent, Promise.resolve())
      const modules = resolve(installedAt, relative(directory, folder), "node_modules")
      const installed = await realpath(modules).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error
      })
      if (installed) await symlink(installed, resolve(folder, "node_modules"), "junction")
    }
  }
}

export async function captureExpected(root: string, expectedSnapshot?: string) {
  const snapshot = await capture(root)
  if (expectedSnapshot !== undefined && snapshot.revision !== expectedSnapshot)
    throw new DocsError(
      "DOCS_PLAN_STALE",
      "Project inputs differ from the reviewed snapshot. Validate the current inputs before continuing.",
      { field: "input.expectedSnapshot" },
    )
  return snapshot
}

export function snapshotSourceMap(snapshot: Snapshot) {
  return Object.fromEntries([...snapshot.files].map(([path, file]) => [path, file.revision]))
}

export async function projectPath(
  root: string,
  file: string,
  extension: ".json" | ".md" | ".mdx" = ".json",
) {
  const path = resolve(root, file)
  const local = relative(root, path)
  if (
    isAbsolute(file) ||
    local !== file ||
    file.startsWith(`..${sep}`) ||
    !file.endsWith(extension) ||
    (await realpath(path)) !== resolve(await realpath(root), local) ||
    !(await lstat(path)).isFile()
  ) {
    throw new DocsError(
      "DOCS_WRITE_CONFLICT",
      `Expected a registered project ${extension === ".json" ? "JSON" : extension === ".mdx" ? "MDX" : "Markdown"} file.`,
      { source: file },
    )
  }
  return path
}

export function toolchainState(inputs: ReadonlyMap<string, { revision: string }>) {
  const entries = lockfiles.flatMap((path) => {
    const file = inputs.get(path)
    return file ? [[path, file.revision] as const] : []
  })
  return {
    lockfiles: Object.fromEntries(entries),
    toolchain: entries.length > 1 ? digest(JSON.stringify(entries)) : entries[0]?.[1],
  }
}

export type Snapshot = Awaited<ReturnType<typeof capture>>
type SnapshotFile = NonNullable<ReturnType<Snapshot["files"]["get"]>>
