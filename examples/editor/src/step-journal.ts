import { randomUUID } from "node:crypto"
import type { ContentTree } from "@docs-sdk-dev/core/content"

export interface LoggedStep {
  client: string
  step: unknown
}

/** Keep the initial tree, room identity and accepted steps together across process lifetimes. */
export async function openStepJournal(path: string, initial: ContentTree) {
  const { DatabaseSync } = await import("node:sqlite")
  const db = new DatabaseSync(path)
  try {
    db.exec(`PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS editor_room (id INTEGER PRIMARY KEY CHECK(id = 1), epoch TEXT NOT NULL, initial TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS editor_steps (version INTEGER PRIMARY KEY, client TEXT NOT NULL, step TEXT NOT NULL);`)
    db.prepare("INSERT OR IGNORE INTO editor_room VALUES (1, ?, ?)").run(
      randomUUID(),
      JSON.stringify(initial),
    )
    const room = db.prepare("SELECT epoch, initial FROM editor_room WHERE id = 1").get()!
    const after = db.prepare(
      "SELECT version, client, step FROM editor_steps WHERE version > ? ORDER BY version",
    )
    const last = db.prepare("SELECT COALESCE(MAX(version), 0) AS version FROM editor_steps")
    const insert = db.prepare("INSERT INTO editor_steps VALUES (?, ?, ?)")
    return {
      epoch: String(room.epoch),
      initial: JSON.parse(String(room.initial)) as ContentTree,
      since(version: number): LoggedStep[] {
        return after.all(version).map((row, i) => {
          if (row.version !== version + i + 1) throw new Error("Incomplete editor step history.")
          return { client: String(row.client), step: JSON.parse(String(row.step)) as unknown }
        })
      },
      append(version: number, entries: LoggedStep[]) {
        db.exec("BEGIN IMMEDIATE")
        try {
          const current = last.get()!.version === version
          if (current)
            entries.forEach((entry, i) =>
              insert.run(version + i + 1, entry.client, JSON.stringify(entry.step)),
            )
          db.exec("COMMIT")
          return current
        } catch (error) {
          db.exec("ROLLBACK")
          throw error
        }
      },
      close() {
        db.close()
      },
    }
  } catch (error) {
    db.close()
    throw error
  }
}
