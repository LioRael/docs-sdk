import { DatabaseSync } from "node:sqlite"
import { createHash } from "node:crypto"
import {
  openPinnedReader,
  readPublicationArtifacts,
  type PublicationHost,
} from "@docs-sdk-dev/core/document-reader"

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")

/** Keep an independently readable, verified publication in a local SQLite database. */
export async function saveOfflinePublication(
  databasePath: string,
  revision: string,
  origin: PublicationHost,
) {
  const db = new DatabaseSync(databasePath)
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS publication_files (
      revision TEXT NOT NULL, path TEXT NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY(revision, path)
    ); CREATE TEMP TABLE incoming (path TEXT PRIMARY KEY, bytes BLOB NOT NULL)`)
    const stage = db.prepare("INSERT INTO incoming (path, bytes) VALUES (?, ?)")
    for await (const { path, bytes } of readPublicationArtifacts(revision, origin))
      stage.run(path, bytes)
    // One SQL statement publishes every staged file. Origin reads hold no write lock on the shared database.
    db.prepare("INSERT OR REPLACE INTO publication_files SELECT ?, path, bytes FROM incoming").run(
      revision,
    )
  } finally {
    db.close()
  }
}

function fileBytes(row: Record<string, unknown> | undefined, path: string) {
  if (!(row?.bytes instanceof Uint8Array)) throw new Error("Missing offline artifact " + path)
  return row.bytes
}

/** The caller owns the database connection for the lifetime of this reader. */
export function openOfflinePublication(db: DatabaseSync, revision: string) {
  const read = db.prepare("SELECT bytes FROM publication_files WHERE revision = ? AND path = ?")
  return openPinnedReader(revision, {
    sha256,
    readBytes: async (path) => fileBytes(read.get(revision, path), path),
  })
}
