import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { execute } from "../packages/cli/src/operations.ts"
import { capture, loadProject, project } from "../packages/node/src/project.ts"

test("Markdown-only project, discovered extensions and root config precedence", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-root-config-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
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
  assert.deepEqual(
    (await inspect()).documents.map((doc) => doc.title),
    ["Start"],
  )
  await put(
    "content/sources/help.source.ts",
    `import { defineSource } from "@docs-sdk-dev/core/sources"; export default defineSource({ sourceId: "help", implementationRevision: "1", load: () => ({ diagnostics: [{ code: "DISCOVERED", message: "Discovered Source", severity: "warning" }] }) })`,
  )
  await put(
    "content/collections/notes.collection.ts",
    'import { inlineSource } from "@docs-sdk-dev/core/sources";\nexport default { id: "notes", scope: "notes", template: { id: "note", source: "content/collections/notes.collection.ts", sections: [] }, from: inlineSource<never>([]) }',
  )
  assert.equal((await inspect()).definition.publishedSources?.[0]?.adapter, "help")
  await put("content/project.ts", 'throw Error("legacy evaluated")')
  await put("docs.inputs.json", '{"schemaVersion":1,"include":[],"environment":[]}')
  await put(
    "docs.config.ts",
    'import title from "./content/title.ts"; export default () => ({ site: { title } })',
  )
  await put("content/title.ts", 'export default "Manual"')
  assert.equal((await inspect()).definition.site?.title, "Manual")
  await put("content/title.ts", 'export default "Revised"')
  assert.equal((await inspect()).definition.site?.title, "Revised")
  await put(
    "docs.config.ts",
    'import notes from "./content/collections/notes.collection.ts"; export default { collections: [notes] }',
  )
  assert.deepEqual(Object.keys((await inspect()).definition.collections()), ["notes"])
  await put(
    "docs.config.ts",
    'import notes from "./content/collections/notes.collection.ts"; export default { collections: [notes, notes] }',
  )
  await assert.rejects(inspect, /Duplicate collection notes/)
  await put(
    "docs.config.ts",
    `import { defineSource } from "@docs-sdk-dev/core/sources"; export default { sources: [defineSource({ sourceId: "other", implementationRevision: "explicit", load: () => ({ facts: [] }) })] }`,
  )
  assert.equal(
    (await inspect()).definition.configuredSources?.get("other")?.implementationRevision,
    "explicit",
  )
  await rm(join(root, "docs.config.ts"))
  await put("content/project.ts", "export const collections = () => ({})")
  const result = await execute(root, { operation: "docs.validate" })
  assert.doesNotMatch(JSON.stringify(result), /DOCS_LEGACY_CONFIG/)
})
