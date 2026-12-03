import { createHash, randomUUID } from "node:crypto"
import { mkdir, mkdtemp, open, readFile, rename, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import {
  isAuthoredContent,
  watchDraft,
  type AuthoredContent,
  type DraftWatchOptions,
  type ContentRelease,
  type ContentRevision,
  type ContentStore,
} from "@docs-sdk-dev/core/edit"

const hash = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("hex")
const isHash = (value: string) => /^[0-9a-f]{64}$/.test(value)
const missing = (error: unknown) =>
  error instanceof Error && "code" in error && error.code === "ENOENT"
const utf8 = new TextDecoder("utf-8", { fatal: true })

async function optional(path: string) {
  try {
    return await readFile(path)
  } catch (error) {
    if (missing(error)) return null
    throw error
  }
}
const readPointer = async (path: string) => (await optional(path))?.toString("utf8") ?? null

function isReleaseDocuments(value: unknown): value is Record<string, string> {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value).every((revision) => typeof revision === "string" && isHash(revision))
  )
}

async function replace(path: string, bytes: string) {
  await mkdir(dirname(path), { recursive: true })
  const temp = path + "." + randomUUID()
  try {
    await writeFile(temp, bytes, { flag: "wx" })
    await rename(temp, path)
  } finally {
    await rm(temp, { force: true })
  }
}

/** A trusted application-owned directory. Writers cooperate via an exclusive lock; readers see atomic pointer updates. */
export function createFileContentStore(directory: string) {
  const live = join(directory, "published")
  const releasePath = (revision: string) => join(directory, "releases", revision)
  const draftPath = (id: string) => join(directory, "drafts", hash(id))
  const versionPath = (id: string, revision: string) =>
    join(directory, "history", hash(id), revision)
  const conflict = (id: string): never => {
    throw new DocsError("DOCS_REVISION_CONFLICT", `Revision changed for ${id}.`)
  }
  const corrupt = (id: string): never => {
    throw new DocsError("DOCS_STORE_INTEGRITY", `Invalid stored revision for ${id}.`)
  }
  function storedJson(bytes: Uint8Array, revision: string, id: string): unknown {
    if (hash(bytes) !== revision) return corrupt(id)
    try {
      return JSON.parse(utf8.decode(bytes))
    } catch {
      return corrupt(id)
    }
  }

  async function locked<T>(operation: () => Promise<T>) {
    await mkdir(directory, { recursive: true })
    const path = join(directory, "writer.lock")
    const lock = await open(path, "wx").catch((error) => {
      if (error.code === "EEXIST")
        throw new DocsError("DOCS_WRITE_CONFLICT", "A writer holds the content store lock.")
      throw error
    })
    try {
      return await operation()
    } finally {
      try {
        await lock.close()
      } finally {
        await rm(path)
      }
    }
  }
  async function read(id: string, pinned?: string): Promise<ContentRevision | null> {
    const revision = pinned ?? (await readPointer(draftPath(id)))
    if (revision === null) return null
    if (!isHash(revision)) return corrupt(id)
    const bytes = await optional(versionPath(id, revision))
    if (bytes === null) return pinned === undefined ? corrupt(id) : null
    const value = storedJson(bytes, revision, id)
    if (!isAuthoredContent(value)) return corrupt(id)
    return { id, revision, value }
  }
  const store: ContentStore = {
    read,
    async commit(id, expected, value) {
      if (!isAuthoredContent(value))
        throw new DocsError("DOCS_EDIT_INVALID", "Invalid authored content.")
      const bytes = canonicalJson(value)
      const revision = hash(bytes)
      return locked(async () => {
        if ((await readPointer(draftPath(id))) !== expected) return conflict(id)
        await replace(versionPath(id, revision), bytes)
        await replace(draftPath(id), revision)
        return { id, revision, value: JSON.parse(bytes) as AuthoredContent }
      })
    },
  }
  async function release(pinned?: string): Promise<ContentRelease | null> {
    const revision = pinned ?? (await readPointer(live))
    if (revision === null) return null
    if (!isHash(revision)) return corrupt("publication")
    const bytes = await optional(releasePath(revision))
    if (bytes === null) return pinned === undefined ? corrupt("publication") : null
    const documents = storedJson(bytes, revision, "publication")
    if (!isReleaseDocuments(documents)) return corrupt("publication")
    return { revision, documents }
  }
  async function readPublishedBatch(ids: readonly string[], pinned?: string) {
    const selected = await release(pinned)
    const result: (ContentRevision | null)[] = []
    // Limit concurrent file reads for large, authorized exports.
    const parallel = 16
    for (let offset = 0; offset < ids.length; offset += parallel) {
      const batch = ids.slice(offset, offset + parallel)
      result.push(
        ...(await Promise.all(
          batch.map(async (id) => {
            if (!selected || !Object.hasOwn(selected.documents, id)) return null
            return (await read(id, selected.documents[id])) ?? corrupt(id)
          }),
        )),
      )
    }
    return result
  }
  return {
    ...store,
    release,
    watch: (id: string, options?: DraftWatchOptions) => watchDraft(store, id, options),
    async publish(expectedLive: string | null, selected: Readonly<Record<string, string>>) {
      const bytes = canonicalJson(selected)
      const documents: unknown = JSON.parse(bytes)
      if (!isReleaseDocuments(documents))
        throw new DocsError("DOCS_EDIT_INVALID", "Expected selected document revisions.")
      return locked(async () => {
        if ((await readPointer(live)) !== expectedLive) return conflict("publication")
        for (const [id, revision] of Object.entries(documents)) {
          if ((await read(id))?.revision !== revision) return conflict(id)
        }
        const revision = hash(bytes)
        await replace(releasePath(revision), bytes)
        await replace(live, revision)
        return { revision, documents }
      })
    },
    rollback(expectedLive: string, revision: string) {
      return locked(async () => {
        if ((await readPointer(live)) !== expectedLive) return conflict("publication")
        const previous = await release(revision)
        if (!previous) throw new DocsError("DOCS_RELEASE_MISSING", `Unknown release ${revision}.`)
        for (const [id, pinned] of Object.entries(previous.documents))
          if (!(await read(id, pinned))) return corrupt(id)
        await replace(live, revision)
        return previous
      })
    },
    async readPublished(id: string, pinned?: string) {
      return (await readPublishedBatch([id], pinned))[0] ?? null
    },
    readPublishedBatch,
  }
}

/** Recover the selected immutable release into a fresh writable store under an existing parent directory. */
export async function recoverFileContentRelease(
  sourceDirectory: string,
  revision: string,
  destinationParent: string,
) {
  const source = createFileContentStore(sourceDirectory)
  const release = await source.release(revision)
  if (!release) throw new DocsError("DOCS_RELEASE_MISSING", `Unknown release ${revision}.`)
  const directory = await mkdtemp(join(destinationParent, "docs-recovered-"))
  try {
    const recovered = createFileContentStore(directory)
    for (const [id, pinned] of Object.entries(release.documents)) {
      const record = await source.read(id, pinned)
      if (!record || (await recovered.commit(id, null, record.value)).revision !== pinned)
        throw new DocsError("DOCS_STORE_INTEGRITY", `Cannot restore revision ${pinned} for ${id}.`)
    }
    const restored = await recovered.publish(null, release.documents)
    if (restored.revision !== revision)
      throw new DocsError(
        "DOCS_STORE_INTEGRITY",
        "Restored publication differs from the selected release.",
      )
    return { directory, release: restored }
  } catch (error) {
    await rm(directory, { recursive: true, force: true })
    throw error
  }
}
