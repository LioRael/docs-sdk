import { createHash } from "node:crypto"
import type { DatabaseSync } from "node:sqlite"
import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import {
  isAuthoredContent,
  type AtomicContentStore,
  type DraftWrite,
  type ContentRelease,
  type PublicationStore,
} from "@docs-sdk-dev/core/edit"

const digest = (json: string) => createHash("sha256").update(json).digest("hex")
const conflict = (id: string): never => {
  throw new DocsError("DOCS_REVISION_CONFLICT", `Revision changed for ${id}.`)
}

/** The host opens, scopes and closes its database. Draft CAS and release selection run under a database write lock. */
export function sqlitePublicationStore(db: DatabaseSync) {
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS content_history (id TEXT, revision TEXT, json TEXT NOT NULL, PRIMARY KEY(id, revision));
    CREATE TABLE IF NOT EXISTS content_heads (id TEXT PRIMARY KEY, revision TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS content_releases (revision TEXT PRIMARY KEY, json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS content_live (singleton INTEGER PRIMARY KEY CHECK(singleton = 1), revision TEXT NOT NULL);
  `)
  function write<T>(action: () => T): T {
    db.exec("BEGIN IMMEDIATE")
    try {
      const result = action()
      db.exec("COMMIT")
      return result
    } catch (error) {
      db.exec("ROLLBACK")
      throw error
    }
  }
  function head(id: string) {
    return db.prepare("SELECT revision FROM content_heads WHERE id = ?").get(id)?.revision as
      string | undefined
  }
  function live() {
    return db.prepare("SELECT revision FROM content_live WHERE singleton = 1").get()?.revision as
      string | undefined
  }
  function verified(json: unknown, revision: string): unknown {
    if (typeof json !== "string" || digest(json) !== revision)
      throw new DocsError("DOCS_STORE_INTEGRITY", `Stored bytes differ from revision ${revision}.`)
    return JSON.parse(json)
  }
  function content(id: string, revision: string | undefined) {
    if (revision === undefined) return null
    const row = db
      .prepare("SELECT json FROM content_history WHERE id = ? AND revision = ?")
      .get(id, revision)
    if (!row) return null
    const value: unknown = verified(row.json, revision)
    if (!isAuthoredContent(value))
      throw new DocsError("DOCS_STORE_INTEGRITY", `Invalid content for ${id}.`)
    return { id, revision, value }
  }
  function release(pinned?: string): ContentRelease | null {
    const revision = pinned ?? live()
    if (revision === undefined) return null
    const row = db.prepare("SELECT json FROM content_releases WHERE revision = ?").get(revision)
    if (!row && pinned === undefined)
      throw new DocsError("DOCS_STORE_INTEGRITY", "Missing live release " + revision + ".")
    return row
      ? { revision, documents: verified(row.json, revision) as ContentRelease["documents"] }
      : null
  }
  function readPublishedBatch(ids: readonly string[], pinned?: string) {
    const selected = release(pinned)
    return ids.map((id) => {
      if (!selected || !Object.hasOwn(selected.documents, id)) return null
      const record = content(id, selected.documents[id])
      if (!record)
        throw new DocsError("DOCS_STORE_INTEGRITY", `Missing published content for ${id}.`)
      return record
    })
  }
  const select = db.prepare("INSERT OR REPLACE INTO content_live VALUES (1, ?)")
  async function commitBatch(writes: readonly DraftWrite[]) {
    return write(() => {
      const ids = new Set<string>()
      return writes.map(({ id, expected, value }) => {
        if (ids.has(id))
          throw new DocsError(
            "DOCS_EDIT_INVALID",
            "A draft batch must contain distinct document IDs.",
          )
        ids.add(id)
        if ((head(id) ?? null) !== expected) return conflict(id)
        if (!isAuthoredContent(value))
          throw new DocsError("DOCS_EDIT_INVALID", "Invalid authored content.")
        const json = canonicalJson(value)
        const revision = digest(json)
        db.prepare("INSERT OR IGNORE INTO content_history VALUES (?, ?, ?)").run(id, revision, json)
        db.prepare("INSERT OR REPLACE INTO content_heads VALUES (?, ?)").run(id, revision)
        return content(id, revision)!
      })
    })
  }
  return {
    async read(id: string, pinned?: string) {
      const revision = pinned ?? head(id)
      const record = content(id, revision)
      if (!record && revision !== undefined && pinned === undefined)
        throw new DocsError("DOCS_STORE_INTEGRITY", `Missing draft content for ${id}.`)
      return record
    },
    async commit(id, expected, value) {
      return (await commitBatch([{ id, expected, value }]))[0]!
    },
    commitBatch,
    release,
    publish(expectedLive, documents) {
      return write(() => {
        if ((live() ?? null) !== expectedLive) return conflict("publication")
        for (const [id, revision] of Object.entries(documents)) {
          if (head(id) !== revision) return conflict(id)
          if (!content(id, revision))
            throw new DocsError("DOCS_STORE_INTEGRITY", `Missing selected content for ${id}.`)
        }
        const json = canonicalJson(documents)
        const revision = digest(json)
        db.prepare("INSERT OR IGNORE INTO content_releases VALUES (?, ?)").run(revision, json)
        select.run(revision)
        return release(revision)!
      })
    },
    rollback(expectedLive, revision) {
      return write(() => {
        if (live() !== expectedLive) return conflict("publication")
        const previous = release(revision)
        if (!previous) throw new DocsError("DOCS_RELEASE_MISSING", `Unknown release ${revision}.`)
        for (const [id, pinned] of Object.entries(previous.documents))
          if (!content(id, pinned))
            throw new DocsError("DOCS_STORE_INTEGRITY", `Missing historical content for ${id}.`)
        select.run(revision)
        return previous
      })
    },
    readPublished(id: string, pinned?: string) {
      return readPublishedBatch([id], pinned)[0] ?? null
    },
    readPublishedBatch,
  } satisfies PublicationStore & AtomicContentStore
}
