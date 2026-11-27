import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { sealArtifacts, verifyArtifacts, verifySite } from "../packages/cli/src/artifacts.ts"

test("verification compares pinned publications by path and bytes", async t => {
  const root = await mkdtemp(join(tmpdir(), "docs-artifacts-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const current = join(root, "dist/site")
  const previous = join(root, "previous")
  for (const dir of [previous, current]) {
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, "manifest.json"), JSON.stringify({ buildRevision: "sample" }))
    await writeFile(join(dir, "__proto__"), dir === previous ? "a" : "b")
    await writeFile(join(dir, dir === previous ? "old" : "new"), "data")
  }
  await assert.rejects(verifyArtifacts(previous), { code: "DOCS_ARTIFACT_INVENTORY_MISSING" })
  const baseline = await sealArtifacts(previous, "sample")
  const sealed = await sealArtifacts(current, "sample")
  const report = await verifySite(root, { expectedRevision: sealed.revision, against: "previous" })
  assert.equal(report.against, baseline.revision)
  assert.deepEqual(report.changes, { added: ["new"], modified: ["__proto__"], removed: ["old"] })
  await assert.rejects(verifyArtifacts(current, baseline.revision), { code: "DOCS_ARTIFACT_INTEGRITY" })
  await symlink(join(current, "new"), join(current, "link"))
  await assert.rejects(verifyArtifacts(current), { code: "DOCS_ARTIFACT_INTEGRITY", message: /regular artifact/ })
})
