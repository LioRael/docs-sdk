import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { documentMarkdown } from "@docs-sdk-dev/core"
import { capture, loadProject, project } from "@docs-sdk-dev/node"

const guides = resolve("apps/web/content/pages")

async function snippets(path: string) {
  const source = await readFile(join(guides, path), "utf8")
  const blocks = [...source.matchAll(/^```ts[^\n]*\n([\s\S]*?)^```$/gm)].map((match) => match[1]!)
  assert.ok(blocks.length, path)
  return blocks
}

test("official SDK guide examples produce real authored and generated documents", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const directory = await mkdtemp(resolve(".docs-sdk/official-guide-"))
  t.after(() => rm(directory, { recursive: true, force: true }))

  async function put(path: string, body: string) {
    const file = join(directory, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, body)
    return file
  }

  const [content] = await snippets("sdk/content-model.md")
  const [collection] = await snippets("sdk/composition.md")
  await Promise.all([
    put("content/pages/operations/retention.ts", content!),
    put("content/catalog/catalog.collection.ts", collection!),
    put("content/catalog/notes/retention.txt", "Retain seven daily backups."),
    put("package.json", '{"private":true,"type":"module"}'),
  ])

  const snapshot = await capture(directory)
  const compiled = await project(snapshot, await loadProject(directory, snapshot)).compile()
  const retention = compiled.find(
    (document) => document.identity.scope === "operations" && document.identity.id === "retention",
  )
  assert.ok(retention)
  assert.match(documentMarkdown(retention), /retention_days=7/)
  const generated = compiled.find((document) => document.sections.some(({ id }) => id === "notes"))
  assert.ok(generated)
  assert.match(documentMarkdown(generated), /Retain seven daily backups/)
})
