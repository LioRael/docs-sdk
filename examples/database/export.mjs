import { DatabaseSync } from "node:sqlite"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

/** The application exports its public documentation view before the SDK takes its build snapshot. */
export function exportArticles(path) {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    const articles = db
      .prepare("SELECT id, title, body FROM help_articles WHERE published = 1 ORDER BY id")
      .all()
    return { schemaVersion: 1, articles }
  } finally {
    db.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!process.argv[2]) throw new Error("Supply the path to the application's help database.")
  process.stdout.write(JSON.stringify(exportArticles(process.argv[2])) + "\n")
}
