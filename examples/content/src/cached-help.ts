import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { pathToFileURL } from "node:url"
import { deserialize, serialize } from "node:v8"
import { canonicalJson } from "@docs-sdk-dev/core"
import {
  createSourceCache,
  createSourceSession,
  type SourceCacheStore,
  type CachedSource,
} from "@docs-sdk-dev/node/sources"
import { sources } from "../docs.config.js"

const digest = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("hex")

/** The application supplies one private database per project and one build ID per deployed provider implementation. */
export async function cachedHelp(root: string, database: DatabaseSync, buildId: string) {
  if (!buildId)
    throw new Error("Supply the build ID of the deployed provider code and its dependencies.")
  database.exec(`PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS source_cache (key TEXT PRIMARY KEY, bytes BLOB NOT NULL, digest TEXT NOT NULL)`)
  const find = database.prepare("SELECT bytes, digest FROM source_cache WHERE key = ?")
  const save = database.prepare(
    "INSERT OR REPLACE INTO source_cache (key, bytes, digest) VALUES (?, ?, ?)",
  )
  const store: SourceCacheStore = {
    get(key) {
      const row = find.get(key)
      if (!(row?.bytes instanceof Uint8Array) || digest(row.bytes) !== row.digest) return
      return deserialize(row.bytes) as CachedSource
    },
    save(entries) {
      database.exec("BEGIN IMMEDIATE")
      try {
        for (const [key, value] of entries) {
          const bytes = serialize(value)
          save.run(key, bytes, digest(bytes))
        }
        database.exec("COMMIT")
      } catch (error) {
        database.exec("ROLLBACK")
        throw error
      }
    },
  }
  const cache = createSourceCache(store).begin()
  const collected: string[] = []
  const measured = sources.map((source) => ({
    ...source,
    load(context: Parameters<typeof source.load>[0]) {
      collected.push(source.sourceId!)
      return source.load(context)
    },
  }))
  const files = sources.flatMap(({ inputs }) =>
    (inputs ?? []).map((input) => (typeof input === "string" ? input : input.path)),
  )
  const host = createSourceSession(
    async (path) => {
      const bytes = await readFile(resolve(root, path))
      return { text: bytes.toString("utf8"), revision: digest(bytes), bytes: () => bytes }
    },
    files,
    undefined,
    [],
    true,
    { cache, hostRevision: buildId },
  )
  const result = await host.publish(measured.map((from) => ({ id: from.sourceId!, from })))
  await cache.commit()
  const assets = [...result.assets].map(([path, bytes]) => [path, digest(bytes)])
  return {
    collected,
    revision: digest(
      canonicalJson({
        facts: result.facts,
        relations: result.relations,
        receipts: result.receipts,
        assets,
      }),
    ),
    assets,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [root, file, buildId] = process.argv.slice(2)
  if (!root || !file || !buildId)
    throw new Error("Expected project directory, database file and deployment build ID.")
  const database = new DatabaseSync(file)
  try {
    console.log(JSON.stringify(await cachedHelp(root, database, buildId)))
  } finally {
    database.close()
  }
}
