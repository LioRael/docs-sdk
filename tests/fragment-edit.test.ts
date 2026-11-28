import assert from "node:assert/strict"
import test from "node:test"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { applyFragment, previewFragment } from "../packages/cli/src/fragment-edit.ts"
import { execute } from "../packages/cli/src/operations.ts"

test("review the shared Markdown authority and commit only the edition and bytes reviewed", async t => {
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "fragment-author-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const name of ["src", "content"]) await cp("examples/content/" + name, resolve(root, name), { recursive: true })
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  const file = "content/sources/auth/en.md"
  const input = { id: "fragment:authentication", context: { locale: "en" }, file, markdown: "Use the **shared key**.\n" }
  const before = await readFile(resolve(root, file), "utf8")
  const review = await previewFragment(root, input)
  assert.deepEqual(review.changedRoutes, ["/api/locale/en/sign-in/", "/guide/locale/en/help/"])
  assert.equal(await readFile(resolve(root, file), "utf8"), before)
  const chinese = { ...input, context: { locale: "zh" }, file: "content/sources/auth/zh.md" }
  assert.deepEqual((await previewFragment(root, chinese)).changedRoutes, ["/api/locale/zh/sign-in/", "/guide/locale/zh/help/"])
  await assert.rejects(previewFragment(root, { ...input, file: chinese.file }), { code: "DOCS_EDIT_INVALID" })
  const request = { ...input, expectedSnapshot: review.snapshot, candidateRevision: review.candidateRevision }
  assert.equal((await execute(root, { operation: "fragment.apply", input: request }, ["read"])).status, "denied")
  await assert.rejects(applyFragment(root, { ...request, markdown: "different" }), { code: "DOCS_WRITE_CONFLICT" })
  await writeFile(resolve(root, chinese.file), "changed")
  await assert.rejects(applyFragment(root, request), { code: "DOCS_PLAN_STALE" })
  request.expectedSnapshot = (await previewFragment(root, input)).snapshot
  assert.equal((await applyFragment(root, request)).status, "applied")
  assert.equal((await applyFragment(root, request)).status, "already_current")
  assert.equal(await readFile(resolve(root, file), "utf8"), input.markdown)
})
