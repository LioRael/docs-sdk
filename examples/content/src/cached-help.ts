import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { pathToFileURL } from "node:url"
import { deserialize, serialize } from "node:v8"
import {
  canonicalJson,
  runProviders,
  type ProviderCacheStore,
  type ProviderCacheEntry,
} from "@docs-sdk-dev/core"
import { providers } from "../content/project.js"

const digest = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("hex")

/** The application supplies one private database per project and one build ID per deployed provider implementation. */
export async function cachedHelp(root: string, database: DatabaseSync, buildId: string) {
  if (!buildId)
    throw new Error("Supply the build ID of the deployed provider code and its dependencies.")
  database.exec(`PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS provider_cache (id TEXT PRIMARY KEY, key TEXT NOT NULL, bytes BLOB NOT NULL, digest TEXT NOT NULL)`)
  const find = database.prepare("SELECT bytes, digest FROM provider_cache WHERE id = ? AND key = ?")
  const save = database.prepare(
    "INSERT OR REPLACE INTO provider_cache (id, key, bytes, digest) VALUES (?, ?, ?, ?)",
  )
  const cache: ProviderCacheStore = {
    get(id, key) {
      const row = find.get(id, key)
      if (!(row?.bytes instanceof Uint8Array) || digest(row.bytes) !== row.digest) return
      const stored = deserialize(row.bytes) as { id: string; entry: ProviderCacheEntry }
      return stored.id === id ? stored.entry : undefined
    },
    set(id, entry) {
      const bytes = serialize({ id, entry })
      save.run(id, entry.key, bytes, digest(bytes))
    },
  }
  const collected: string[] = []
  const measured = providers.map((provider) => ({
    ...provider,
    collect(read: Parameters<typeof provider.collect>[0]) {
      collected.push(provider.id)
      return provider.collect(read)
    },
  }))
  const result = await runProviders(
    measured,
    async (path) => {
      const bytes = await readFile(resolve(root, path))
      return { text: bytes.toString("utf8"), revision: digest(bytes), bytes: () => bytes }
    },
    digest,
    { cache, hostRevision: buildId },
  )
  const assets = [...result.assets].map(([path, bytes]) => [path, digest(bytes)])
  return {
    collected,
    revision: digest(
      canonicalJson({
        entities: result.entities,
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
