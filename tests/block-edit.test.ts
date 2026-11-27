import { spawnSync } from "node:child_process"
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

test("the help host commits reviewed migration bytes through the write operation and detects competing drafts", async t => {
  const { reviewHelpUpgrade } = await import("../examples/content/src/help.ts")
  const { execute } = await import("../packages/cli/src/operations.ts")
  const { digest } = await import("../packages/cli/src/project.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-native-commit-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const file = "content/help.json"
  const path = join(root, file)
  await mkdir(join(root, "content"))
  const original = await readFile("examples/content/content/sources/help.json", "utf8")
  await writeFile(path, original)
  const candidate = reviewHelpUpgrade(original).source
  const input = { file, candidate, expectedSourceRevision: digest(original), candidateRevision: digest(candidate) }
  const run = (values = input) => execute(root, { operation: "content.replace", input: values }, ["write"], false)
  assert.equal((await execute(root, { operation: "content.replace", input }, ["read"], false)).status, "denied")
  assert.equal((await run({ ...input, candidate: candidate + " " })).diagnostics[0]?.code, "DOCS_WRITE_CONFLICT")
  const invalid = '{"schemaVersion":1,"blocks":false}'
  assert.equal((await run({ ...input, candidate: invalid, candidateRevision: digest(invalid) })).diagnostics[0]?.code, "DOCS_CONTENT_JSON")
  const alternative = original + "\n"
  const competing = { ...input, candidate: alternative, candidateRevision: digest(alternative) }
  const results = await Promise.all([run(), run(competing)])
  assert.equal(results.filter(result => result.status === "ok").length, 1)
  const winner = results[0]!.status === "ok" ? input : competing
  const loser = winner === input ? competing : input
  assert.equal((await run(loser)).diagnostics[0]?.code, "DOCS_WRITE_CONFLICT")
  assert.deepEqual((await run(winner)).result, { status: "already_current", sourceApplied: false })
  assert.equal(await readFile(path, "utf8"), winner.candidate)
  if (winner === competing) {
    assert.deepEqual((await run({ ...input, expectedSourceRevision: winner.candidateRevision })).result, { status: "applied", sourceApplied: true })
  }
  assert.equal(await readFile(path, "utf8"), candidate)
})

test("the built CLI reads a large reviewed document from stdin and retains operation permissions", async t => {
  const { digest } = await import("../packages/cli/src/project.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-native-stdin-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  const file = "content/article.json", original = '{"schemaVersion":1,"blocks":[]}'
  const candidate = JSON.stringify({ schemaVersion: 1, blocks: [{ type: "markdown", value: "多年生植物🌿".repeat(20000) }] })
  await writeFile(join(root, file), original)
  const input = JSON.stringify({ file, candidate, expectedSourceRevision: digest(original), candidateRevision: digest(candidate) })
  const call = (input: string, allow: string) => spawnSync(process.execPath,
    ["packages/cli/dist/cli.js", "op", "content.replace", "-", "--allow", allow, "--no-project-code", "--root", root], { input, encoding: "utf8" })
  assert.equal(JSON.parse(call(input, "read").stdout).status, "denied")
  assert.equal(JSON.parse(call("{", "write").stderr).diagnostics[0].code, "DOCS_COMMAND_FAILED")
  assert.equal(await readFile(join(root, file), "utf8"), original)
  const applied = call(input, "write")
  assert.equal(applied.status, 0, applied.stderr)
  assert.equal(JSON.parse(applied.stdout).result.status, "applied")
  assert.equal(await readFile(join(root, file), "utf8"), candidate)
})
