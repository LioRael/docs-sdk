import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { buildSite, operations } from "../packages/cli/src/operations.ts"

test("site audit verifies captured HTML, reports the editable source and clears a repaired metadata gap", async t => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(join(directory, "audit-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  const file = "content/pages/guide/start.md"
  await writeFile(join(root, file), "# Start\n\nBuild an example.")
  const operation = operations.find(item => item.id === "docs.audit")!
  const report = async () => {
    const result = await buildSite(root)
    const audit = await operation.run({ site: true, expectedInventoryRevision: result.inventoryRevision } as never, { root }) as {
      diagnostics: { code: string; location: { source: string } }[]; site: { matchesWorkingSnapshot: boolean }
    }
    assert.ok(audit.site.matchesWorkingSnapshot)
    return audit
  }
  const before = await report()
  assert.ok(before.diagnostics.some(item => item.code === "DOCS_SITE_CANONICAL" && item.location.source === file))
  await writeFile(join(root, "docs.config.ts"), 'export default {site:{url:"https://garden.example"}}')
  assert.ok(!(await report()).diagnostics.some(item => item.code.startsWith("DOCS_SITE_CANONICAL")))
  assert.equal(await readFile(join(root, file), "utf8"), "# Start\n\nBuild an example.")
})
