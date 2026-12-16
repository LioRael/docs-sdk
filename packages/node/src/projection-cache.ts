import {
  captureProjectionEvidence,
  restoreProjectionEvidence,
  type ProjectionEvidence,
} from "@docs-sdk-dev/core/internal/projection-evidence"
import type { ProjectionCache } from "@docs-sdk-dev/core"
import { createHash, randomUUID } from "node:crypto"
import { lstat, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

type Projection = NonNullable<ReturnType<ProjectionCache["get"]>>
type Entry<Value> = [string, Value]
const hash = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex")
const fileLimit = 32 * 1024 * 1024
const capacity = 4096
const format = 1

async function packageRoot(name: string, from: string) {
  const paths = createRequire(join(from, "package.json")).resolve.paths(name) ?? []
  for (const directory of paths) {
    const root = join(directory, name)
    try {
      await lstat(join(root, "package.json"))
      return realpath(root)
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code !== "ENOENT" &&
        (error as NodeJS.ErrnoException).code !== "ENOTDIR"
      )
        throw error
    }
  }
  throw new Error(`Cannot fingerprint ${name}.`)
}

async function packageCode(root: string, subdir: string): Promise<[string, string][]> {
  const fingerprints: [string, string][] = []
  const batch: string[] = []
  async function readBatch() {
    const paths = batch.splice(0)
    const hashed = await Promise.all(
      paths.map(async (path): Promise<[string, string]> => [
        path,
        hash(await readFile(join(root, path))),
      ]),
    )
    fingerprints.push(...hashed)
  }
  async function visit(directory: string) {
    const entries = await readdir(join(root, directory), { withFileTypes: true })
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (entry.name === "node_modules" || entry.name === ".git") continue
      const path = directory ? `${directory}/${entry.name}` : entry.name
      if (entry.isDirectory()) await visit(path)
      else if (/\.(?:[cm]?js|json|wasm|node)$/.test(path)) {
        batch.push(path)
        if (batch.length === 16) await readBatch()
      }
    }
  }
  // Read a bounded batch at a time, then append results in the original traversal order.
  await visit(subdir)
  if (batch.length) await readBatch()
  return fingerprints
}

async function compilerRevision() {
  const cli = dirname(fileURLToPath(import.meta.url))
  const core = await packageRoot("@docs-sdk-dev/core", cli)
  const queue = [core]
  const locations = new Map([[core, 0]])
  const packages: unknown[] = []
  for (const root of queue) {
    const metadata = await readFile(join(root, "package.json"), "utf8")
    const manifest = JSON.parse(metadata) as { dependencies?: Record<string, string> }
    const dependencies = await Promise.all(
      Object.keys(manifest.dependencies ?? {})
        .sort()
        .map(async (name) => [name, await packageRoot(name, root)] as const),
    )
    // Preserve the resolved dependency graph without tying it to a machine's install paths.
    const edges = dependencies.map(([name, dependency]) => {
      let id = locations.get(dependency)
      if (id === undefined) {
        id = queue.length
        locations.set(dependency, id)
        queue.push(dependency)
      }
      return [name, id] as const
    })
    packages.push([hash(metadata), edges, await packageCode(root, root === core ? "dist" : "")])
  }
  const resolver = await readFile(join(cli, "project.js")).catch((error) => {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
    return readFile(join(cli, "project.ts"))
  })
  return hash(JSON.stringify([format, process.version, hash(resolver), packages]))
}

let fingerprint: Promise<string> | undefined

async function readEntries<Value>(
  file: string,
  revision: string,
  isValue: (value: unknown) => value is Value,
): Promise<Entry<Value>[]> {
  try {
    const info = await lstat(file)
    if (!info.isFile() || info.size > fileLimit) return []
    const stored = await readFile(file)
    const payload = stored.subarray(65)
    if (
      stored.byteLength > fileLimit ||
      stored[64] !== 10 ||
      stored.toString("ascii", 0, 64) !== hash(payload)
    )
      return []
    const saved = JSON.parse(new TextDecoder("utf8", { fatal: true }).decode(payload)) as {
      revision: string
      entries: Entry<Value>[]
    }
    return saved.revision === revision &&
      Array.isArray(saved.entries) &&
      saved.entries.length <= capacity &&
      saved.entries.every(
        (entry) => Array.isArray(entry) && typeof entry[0] === "string" && isValue(entry[1]),
      )
      ? saved.entries
      : []
  } catch {
    return []
  }
}

/** A disposable, process-local view of one verified cache file. Only hashes of lookup keys are saved. */
export async function openBuildCache<Value>(
  root: string,
  name: string,
  isValue: (value: unknown) => value is Value,
) {
  let revision: string
  let directory: string
  try {
    revision = await (fingerprint ??= compilerRevision())
    const project = await realpath(root)
    directory = project
    for (const part of [".docs-sdk", "cache", name]) {
      directory = resolve(directory, part)
      await mkdir(directory).catch((error) => {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
      })
      if (!(await lstat(directory)).isDirectory()) return
    }
  } catch {
    return
  }
  const file = join(directory, `v${format}.json`)
  const entries = new Map(await readEntries(file, revision, isValue))
  const stats = { hits: 0, misses: 0 }
  let version = 0
  let written = 0
  let pending = Promise.resolve()
  const cache = {
    get(key: string) {
      const slot = hash(key)
      const value = entries.get(slot)
      if (value !== undefined) {
        stats.hits++
        entries.delete(slot)
        entries.set(slot, value)
      } else stats.misses++
      return value
    },
    set(key: string, value: Value) {
      const slot = hash(key)
      entries.delete(slot)
      entries.set(slot, value)
      if (entries.size > capacity) entries.delete(entries.keys().next().value!)
      version++
    },
  }
  function save() {
    if (written === version) return pending
    const next = pending.then(writeDirty)
    pending = next.catch(() => {})
    return next
  }
  async function writeDirty() {
    if (written === version) return
    const current = version
    const prefix = '{"revision":' + JSON.stringify(revision) + ',"entries":['
    const newest: string[] = []
    let bytes = 65 + Buffer.byteLength(prefix) + 2
    // Preserve useful entries when the byte budget fills before the entry-count limit.
    for (const entry of [...entries].reverse()) {
      const encoded = JSON.stringify(entry)
      const cost = Buffer.byteLength(encoded) + (newest.length ? 1 : 0)
      if (bytes + cost > fileLimit) continue
      newest.push(encoded)
      bytes += cost
    }
    const body = prefix + newest.reverse().join(",") + "]}"
    const temporary = join(directory, `.cache-${randomUUID()}.tmp`)
    try {
      await writeFile(temporary, hash(body) + "\n" + body, { mode: 0o600, flag: "wx" })
      await rename(temporary, file)
      written = current
    } catch {
      await rm(temporary, { force: true }).catch(() => {})
    }
  }
  return { cache, stats, save }
}

export async function openProjectionCache(
  root: string,
): ReturnType<typeof openBuildCache<Projection>> {
  type Stored = Projection | { projection: Projection; evidence?: ProjectionEvidence }
  const isProjection = (value: unknown): value is Projection => {
    const projection = value as Partial<Projection> | null
    return (
      typeof projection?.html === "string" &&
      typeof projection.markdown === "string" &&
      Array.isArray(projection.losses)
    )
  }
  const store = await openBuildCache(
    root,
    "projections",
    (value): value is Stored =>
      isProjection(value) ||
      (!!value &&
        typeof value === "object" &&
        "projection" in value &&
        isProjection(value.projection)),
  )
  if (!store) return
  return {
    ...store,
    cache: {
      get(key: string) {
        const stored = store.cache.get(key)
        if (!stored || !("projection" in stored)) return stored
        restoreProjectionEvidence(stored.projection, stored.evidence, hash)
        return stored.projection
      },
      set(key: string, projection: Projection) {
        const evidence = captureProjectionEvidence(projection, hash)
        store.cache.set(key, evidence ? { projection, evidence } : projection)
      },
    },
  }
}

export async function openCompilationStores(
  root: string,
  {
    projections = process.env.DOCS_SDK_PROJECTION_CACHE === "on",
    assemblies = process.env.DOCS_SDK_ASSEMBLY_CACHE === "on",
    entities = process.env.DOCS_SDK_INDEX_CACHE === "on",
    search = process.env.DOCS_SDK_INDEX_CACHE === "on",
    shards = false,
  } = {},
) {
  const isText = (value: unknown): value is string => typeof value === "string"
  const [projectionStore, assemblyStore, entityStore, searchStore, shardStore] = await Promise.all([
    projections ? openProjectionCache(root) : undefined,
    assemblies ? openBuildCache(root, "page-assemblies", isText) : undefined,
    entities ? openBuildCache(root, "semantic-entities", isText) : undefined,
    search ? openBuildCache(root, "search-text", isText) : undefined,
    shards ? openBuildCache(root, "semantic-shards", isText) : undefined,
  ])
  return {
    projections: projectionStore,
    assemblies: assemblyStore,
    entities: entityStore,
    search: searchStore,
    shards: shardStore,
    async save() {
      await Promise.all([
        projectionStore?.save(),
        assemblyStore?.save(),
        entityStore?.save(),
        searchStore?.save(),
        shardStore?.save(),
      ])
    },
  }
}
