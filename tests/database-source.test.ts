import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { copyFile, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"
import { capture, loadProject, project } from "../packages/node/src/project.ts"

test("SQLite publishing reads an explicit public snapshot and tracks row changes and removals", async (t) => {
  const { DatabaseSync } = await import("node:sqlite")
  const base = await mkdtemp(join(tmpdir(), "docs-sqlite-source-"))
  t.after(() => rm(base, { recursive: true, force: true }))
  const dbPath = join(base, "help.sqlite")
  const db = new DatabaseSync(dbPath)
  t.after(() => db.close())
  db.exec("CREATE TABLE help_articles(id TEXT PRIMARY KEY,title TEXT,body TEXT,published INTEGER)")
  const add = db.prepare("INSERT INTO help_articles VALUES(?,?,?,?)")
  add.run("reset", "Reset access", "Open settings.", 1)
  add.run("draft", "Draft", "Private draft text.", 0)
  const root = join(base, "site")
  await mkdir(join(root, "content"), { recursive: true })
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await copyFile(resolve("examples/database/docs.config.ts"), join(root, "docs.config.ts"))
  async function publishInput() {
    const bytes = execFileSync(process.execPath, [
      "--experimental-sqlite",
      resolve("examples/database/export.mjs"),
      dbPath,
    ])
    assert.ok(!bytes.includes("Private draft text."))
    await writeFile(join(root, "content/articles.json"), bytes)
  }
  async function compile() {
    const snapshot = await capture(root)
    return project(snapshot, await loadProject(root, snapshot)).compile()
  }
  await publishInput()
  const [first] = await compile()
  assert.equal(first.title, "Reset access")
  assert.equal(first.entities![0].provenance[0].symbol, "reset")
  db.exec("UPDATE help_articles SET body='Open the account panel.' WHERE id='reset'")
  assert.deepEqual(await compile(), [first])
  await publishInput()
  const [changed] = await compile()
  assert.match(changed.sections[0].artifacts[0].markdown, /account panel/)
  assert.notEqual(
    changed.entities![0].provenance[0].revision,
    first.entities![0].provenance[0].revision,
  )
  db.exec("DELETE FROM help_articles WHERE id='reset'")
  await publishInput()
  assert.deepEqual(await compile(), [])
})
