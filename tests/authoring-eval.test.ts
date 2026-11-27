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
  await writeFile(path, original.replace("| Authorization |", "| X-Account-Token |"))
  assert.deepEqual(await gradeAuthoringEval(run), { pass: true, failures: [] })
  await writeFile(resolve(root, "content/sources/auth/zh.md"), "X-Account-Token")
  assert.match((await gradeAuthoringEval(run)).failures[0]!, /outside the assigned fragment/)
})
