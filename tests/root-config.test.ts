import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { capture, loadProject, project } from "../packages/cli/src/project.ts"

test("Markdown-only project, discovered extensions and root config precedence", async t => {
  const root = await mkdtemp(join(tmpdir(), "docs-root-config-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function put(path: string, source: string) {
    const file = join(root, path)
    await mkdir(join(file, ".."), { recursive: true })
    await writeFile(file, source)
  }
  async function inspect() {
    const snapshot = await capture(root)
    const definition = await loadProject(root, snapshot)
    return { definition, documents: await project(snapshot, definition).compile() }
  }
  await put("content/pages/help/start.md", "# Start")
  assert.deepEqual((await inspect()).documents.map(doc => doc.title), ["Start"])
  await put("content/providers/help.provider.ts", 'export default { id: "help", revision: "1", collect: () => ({ entities: [] }) }')
  await put("content/collections/notes.collection.ts", 'export default { id: "notes", scope: "notes", template: { id: "note", source: "content/collections/notes.collection.ts", sections: [] }, load: () => [] }')
  assert.equal((await inspect()).definition.providerReceipts?.[0]?.id, "help")
  await put("content/project.ts", 'throw Error("legacy evaluated")')
  await put("docs.inputs.json", '{"schemaVersion":1,"include":[],"environment":[]}')
  await put("docs.config.ts", 'import title from "./content/title.ts"; export default () => ({ site: { title } })')
  await put("content/title.ts", 'export default "Manual"')
  assert.equal((await inspect()).definition.site?.title, "Manual")
  await put("content/title.ts", 'export default "Revised"')
  assert.equal((await inspect()).definition.site?.title, "Revised")
  await put("docs.config.ts", 'import notes from "./content/collections/notes.collection.ts"; export default { collections: [notes] }')
  await assert.rejects(inspect, /Duplicate collection notes/)
})
