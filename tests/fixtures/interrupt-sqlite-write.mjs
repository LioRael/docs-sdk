// Stop after SQLite executes the selected write and before the real adapter can commit its transaction.
import { writeSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import { sqlitePublicationStore } from "../../examples/content/src/sqlite-store.ts"

const [file, operation, input] = process.argv.slice(2)
const db = new DatabaseSync(file)
const table = operation === "commitBatch" ? "content_heads" : "content_live"
const prepare = db.prepare.bind(db)
db.prepare = sql => {
  const statement = prepare(sql)
  if (sql.startsWith("INSERT OR REPLACE INTO " + table + " ")) {
    const run = statement.run.bind(statement)
    statement.run = (...args) => {
      run(...args)
      writeSync(1, "wrote " + table + "\n")
      process.kill(process.pid, "SIGKILL")
    }
  }
  return statement
}
const store = sqlitePublicationStore(db)
await store[operation](...JSON.parse(input))
throw new Error("Writer completed without reaching its interruption point")
