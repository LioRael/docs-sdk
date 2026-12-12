import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import test, { type TestContext } from "node:test"
import { executeOperation } from "@docs-sdk-dev/core"
import { guideOperations } from "../packages/cli/src/operations-guides.js"
import { verifyGuide } from "../packages/cli/src/verify-guide.js"

const source = "tutorial.md"
const tutorial = () => readFile("examples/executable-guides/content/pages/guide/publish.md", "utf8")
const digest = (body: string) => createHash("sha256").update(body).digest("hex")
async function fixture(t: TestContext) {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/guide-verification-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

test("tutorial verification requires consent and cannot run in a read-only or untrusted profile", async () => {
  const host = { root: "/missing-project" }
  await assert.rejects(verifyGuide({ source }, host), { code: "DOCS_EXAMPLE_PERMISSION" })
  const request = { operation: "guides.verify", input: { source, allowExecute: true } }
  for (const result of [
    await executeOperation(guideOperations, request, { host, digest, allow: ["read"] }),
    await executeOperation(guideOperations, request, {
      host,
      digest,
      allow: ["write"],
      allowProjectCode: false,
    }),
  ])
    assert.equal(result.status, "denied")
})

test("the entire guide is checked for stale input, path escapes and invalid commands before running", async (t) => {
  const root = await fixture(t)
  const body = await tutorial()
  const path = join(root, source)
  const check = (expectedDigest?: string) =>
    verifyGuide({ source, allowExecute: true, expectedDigest }, { root })
  await writeFile(path, body)
  await assert.rejects(check("0".repeat(64)), { code: "DOCS_EXAMPLE_INPUT_CHANGED" })
  for (const invalid of [
    body.replace("content/pages/guide/restore.md", "content/../../outside.md"),
    body.replace("docs build", "docs build && touch marker"),
    body.replace("guide/restore/index.html", "../secret.html"),
    body.replace("docs validate", "npm install"),
    body.replace("docs build", "docs validate"),
    "```json docs-interact\n" +
      JSON.stringify({ example: "tabs", actions: [{ action: "click", role: "tab" }] }) +
      "\n```",
    "```json docs-interact\n" +
      JSON.stringify({
        example: "tabs",
        actions: [{ action: "visible", role: "tab", script: "invalid" }],
      }) +
      "\n```",
  ]) {
    await writeFile(path, invalid)
    await assert.rejects(check(), { code: "DOCS_OPERATION_INPUT" })
  }
  await symlink(path, join(root, "alias.md"))
  await assert.rejects(verifyGuide({ source: "alias.md", allowExecute: true }, { root }), {
    code: "DOCS_WRITE_CONFLICT",
  })
  assert.deepEqual((await readdir(root)).sort(), ["alias.md", source])
})

test("a pinned guide validates, builds and checks both artifacts without touching the working project", async (t) => {
  const root = await fixture(t)
  const body = "---\ntitle: Tutorial\n---\n\n```sh\nexit 1\n```\n\n" + (await tutorial())
  await writeFile(join(root, source), body)
  await writeFile(
    join(root, "docs.config.ts"),
    'throw new Error("host configuration must not run")',
  )
  const request = { source, expectedDigest: digest(body), allowExecute: true }
  const report = await verifyGuide(request, { root })
  assert.equal(report.status, "pass", JSON.stringify(report))
  assert.equal(report.digest, request.expectedDigest)
  assert.deepEqual(
    report.steps.map((step) => step.kind),
    ["write", "validate", "build", "expect", "expect"],
  )
  assert.equal(report.steps[0]!.line, 13)
  assert.match(JSON.stringify(report.steps[2]), /"inventoryRevision":"[a-f0-9]{64}"/)
  assert.deepEqual(await readdir(join(root, ".docs-sdk")), [])
  assert.deepEqual((await readdir(root)).sort(), [".docs-sdk", "docs.config.ts", source])
  await writeFile(
    join(root, source),
    body.replace('"contains": "Verify the checksum"', '"contains": "missing instruction"'),
  )
  const failure = await verifyGuide({ source, allowExecute: true }, { root })
  assert.equal(failure.status, "fail")
  assert.deepEqual(
    failure.steps.slice(-2).map((step) => step.status),
    ["failed", "skipped"],
  )
  assert.deepEqual(await readdir(join(root, ".docs-sdk")), [])
})
