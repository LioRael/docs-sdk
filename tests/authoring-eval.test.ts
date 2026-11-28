import { parseContentMarkdown, projectContent } from "@docs-sdk-dev/core/content"
import { patchContent } from "@docs-sdk-dev/core/edit"
import { applyFragment, previewFragment } from "../packages/cli/src/fragment-edit.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { readFile, readlink, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { prepareAuthoringEval, gradeAuthoringEval } from "../scripts/eval-authoring.ts"
import { check } from "../packages/cli/src/check.ts"

test("authoring task grades the published explanation, reference and source scope without advancing the working baseline", async t => {
  const { root, run } = await prepareAuthoringEval()
  t.after(async () => { await rm(root, { recursive: true, force: true }); await rm(root + ".json", { force: true }) })
  const baseline = await readlink(resolve(root, "dist/site"))
  assert.equal((await gradeAuthoringEval(run)).failures.length, 2)
  assert.equal(await readlink(resolve(root, "dist/site")), baseline)
  const finding = (await check(root)).findings.find(item => item.contract === "reference-current")!
  const pin = /pin revision ([0-9a-f]{64})/.exec(finding.message)![1]!
  const page = resolve(root, "content/pages/tasks/sign-in.md")
  const reviewed = (await readFile(page, "utf8")).replace(/revision: [0-9a-f]{64}/, "revision: " + pin)
  await writeFile(page, reviewed)
  assert.equal((await gradeAuthoringEval(run)).failures.length, 1)
  await writeFile(page, reviewed.replace("POST /session", "POST /v2/sessions"))
  assert.deepEqual(await gradeAuthoringEval(run), { pass: true, failures: [] })
  await writeFile(resolve(root, "content/project.ts"), 'throw new Error("Changed project code executed")')
  assert.match((await gradeAuthoringEval(run)).failures[0]!, /outside the assigned page/)
})

test("shared authoring eval checks the published and embedded views, source ownership and retained content", async t => {
  const { root, run } = await prepareAuthoringEval("shared-header")
  t.after(async () => { await rm(root, { recursive: true, force: true }); await rm(root + ".json", { force: true }) })
  assert.equal((await gradeAuthoringEval(run)).failures.length, 3)
  const path = resolve(root, "content/sources/auth/en.md")
  const original = await readFile(path, "utf8")
  await writeFile(path, "X-Account-Token")
  assert.equal((await gradeAuthoringEval(run)).failures.length, 1)
  await writeFile(path, original)
  const parsed = parseContentMarkdown(original)
  const index = parsed.content.blocks.findIndex(block => block.type === "table")
  const table = parsed.content.blocks[index]!
  assert.equal(table.type, "table")
  table.rows[1]![0] = [{ type: "text", value: "X-Account-Token" }]
  const range = parsed.ranges[index]!
  const draft = patchContent({ format: "markdown", source: original }, {
    type: "markdown.block", expected: original.slice(range.start, range.end), start: range.start,
    replacement: projectContent({ schemaVersion: 1, blocks: [table] }).markdown.trimEnd(),
  })
  assert.equal(draft.format, "markdown")
  const request = { id: "fragment:authentication", context: { locale: "en" }, file: "content/sources/auth/en.md", markdown: draft.source }
  const preview = await previewFragment(root, request)
  await applyFragment(root, { ...request, expectedSnapshot: preview.snapshot, candidateRevision: preview.candidateRevision })
  assert.deepEqual(await gradeAuthoringEval(run), { pass: true, failures: [] })
  await writeFile(resolve(root, "content/sources/auth/zh.md"), "X-Account-Token")
  assert.match((await gradeAuthoringEval(run)).failures[0]!, /outside the assigned fragment/)
})

test("native authoring eval grades a reviewed fallback edit while preserving the rendered guide and adjacent source bytes", async t => {
  const { execute } = await import("../packages/cli/src/operations.ts")
  const { root, run, instructions } = await prepareAuthoringEval("endpoint-fallback")
  t.after(async () => { await rm(root, { recursive: true, force: true }); await rm(root + ".json", { force: true }) })
  const file = "content/sources/help.json"
  const path = resolve(root, file)
  const baseline = await readlink(resolve(root, "dist/site"))
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /requested sentence/)
  const sentence = /exactly “([^”]+)”/.exec(instructions)![1]!
  const input = { file, blockId: "endpoint", path: ["fallbackText"], replacement: JSON.stringify(sentence) }
  const preview = await execute(root, { operation: "block.preview", input }, ["read"], false)
  assert.equal(preview.status, "ok")
  const { snapshot, candidateRevision } = preview.result as { snapshot: string; candidateRevision: string }
  const applied = await execute(root, { operation: "block.apply", input: { ...input, expectedSnapshot: snapshot, candidateRevision } }, ["read", "write"], false)
  assert.equal(applied.status, "ok")
  assert.deepEqual(await gradeAuthoringEval(run), { pass: true, failures: [] })
  const updated = await readFile(path, "utf8")
  await writeFile(path, updated.replace('"schemaVersion": 1', '"schemaVersion":  1'))
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /original bytes/)
  await writeFile(path, updated.replace('"default": ""', '"default": "Changed label"'))
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /published English guide/)
  await rm(path)
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /Missing assigned source/)
  await writeFile(path, updated)
  await writeFile(resolve(root, "content/project.ts"), 'throw new Error("Modified project executed")')
  assert.match((await gradeAuthoringEval(run)).failures[0]!, /outside the assigned native document/)
  assert.equal(await readlink(resolve(root, "dist/site")), baseline)
})
