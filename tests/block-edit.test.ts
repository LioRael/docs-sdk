import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { applyBlock, previewBlock } from "../packages/cli/src/block-edit.ts"

test("native help block review preserves other bytes and rejects stale or unreviewed writes", async t => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-block-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  const file = "content/help.json"
  const path = join(root, file)
  const original = (await readFile("examples/content/content/sources/help.json", "utf8")).replaceAll("\n", "\r\n")
  await writeFile(path, original)
  const edit = { file, blockId: "endpoint", replacement: '{"blockId":"endpoint","type":"markdown","value":"Use a 🔑."}' }
  const preview = await previewBlock(root, edit)
  assert.equal(await readFile(path, "utf8"), original)
  const request = { ...edit, expectedSnapshot: preview.snapshot, candidateRevision: preview.candidateRevision }
  await assert.rejects(applyBlock(root, { ...request, replacement: edit.replacement.replace("🔑", "key") }), { code: "DOCS_WRITE_CONFLICT" })
  await writeFile(join(root, "content/other.md"), "changed")
  await assert.rejects(applyBlock(root, request), { code: "DOCS_PLAN_STALE" })
  request.expectedSnapshot = (await previewBlock(root, edit)).snapshot
  assert.equal((await applyBlock(root, request)).status, "applied")
  assert.equal((await applyBlock(root, request)).status, "already_current")
  assert.equal(await readFile(path, "utf8"), original.replace(preview.before, edit.replacement))
  const leaf = { file, blockId: "endpoint", path: ["value"], replacement: '"Use the new key."' }
  const nested = await previewBlock(root, leaf)
  assert.equal(nested.before, '"Use a 🔑."')
  await applyBlock(root, { ...leaf, expectedSnapshot: nested.snapshot, candidateRevision: nested.candidateRevision })
  assert.equal(await readFile(path, "utf8"), original.replace(preview.before, edit.replacement.replace(nested.before, leaf.replacement)))
  await assert.rejects(previewBlock(root, { ...edit, replacement: " " + edit.replacement }), { code: "DOCS_EDIT_INVALID" })
})
