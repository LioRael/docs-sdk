import assert from "node:assert/strict"
import test from "node:test"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { check } from "../packages/cli/src/check.ts"
import { buildSite, execute } from "../packages/cli/src/operations.ts"

test("project graph contracts inspect outgoing relation types and gate the candidate build", async t => {
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "graph-contract-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const name of ["src", "content"]) await cp("examples/content/" + name, resolve(root, name), { recursive: true })
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  const config = resolve(root, "content/project.ts")
  const source = await readFile(config, "utf8")
  assert.equal((await check(root)).status, "pass")
  const article = resolve(root, "content/sources/help.json")
  const original = await readFile(article, "utf8")
  const tree = JSON.parse(original)
  tree.blocks = tree.blocks.filter((block: { blockId?: string }) => block.blockId !== "endpoint")
  await writeFile(article, JSON.stringify(tree))
  const report = await check(root, { changed: true })
  assert.equal(report.scope.mode, "all")
  assert.equal(report.status, "fail")
  assert.ok(report.findings.some(item => item.contract === "help-cites-api" && item.entity.includes("#instructions")))
  const validation = await execute(root, { operation: "docs.validate" }, ["read"])
  assert.ok(validation.diagnostics.some(item => item.code === "DOCS_CONTRACT_FAILED"))
  await assert.rejects(buildSite(root), { code: "DOCS_CONTRACT_FAILED" })
  await writeFile(article, original)
  await writeFile(config, source.replace('id: "help-cites-api"', 'id: "reference-current"'))
  await assert.rejects(check(root), { code: "DOCS_CONTRACT_CONFIG" })
})

test("changed checks compare and validate the same graph from a live provider", async t => {
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "live-contract-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content"))
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  await writeFile(resolve(root, "content/project.ts"), `
    let calls = 0
    export const collections = () => ({})
    export const providers = [{ id: "live", revision: "1", collect() {
      const description = ++calls % 2 === 0 ? "" : "The item name."
      return { entities: [{ id: "field:items/Item#name", type: "field", data: { name: "name", description }, provenance: [] }] }
    } }]
    export const contracts = { "field-has-description": { severity: "error" } }
  `)
  const baseline = await buildSite(root)
  const report = await check(root, { changed: true })
  assert.equal(report.scope.mode, "changed")
  assert.equal(report.status, "fail")
  assert.deepEqual(report.findings.map(finding => [finding.contract, finding.entity]), [["field-has-description", "field:items/Item#name"]])
  assert.equal((await check(root, { changed: true })).status, "pass")
  const manifest = JSON.parse(await readFile(resolve(root, "dist/site/manifest.json"), "utf8"))
  assert.equal(manifest.buildRevision, baseline.buildRevision)
})

test("changed-only checks detect removed waivers and enabled rules without fact changes", async t => {
  const parent = resolve(".docs-sdk")
  await mkdir(parent, { recursive: true })
  const root = await mkdtemp(resolve(parent, "contract-policy-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content"))
  const entity = "field:items/Item#name"
  const configure = (rule: object) => writeFile(resolve(root, "content/project.ts"), `
    export const collections = () => ({})
    export const providers = [{ id: "fields", revision: "1", collect() {
      return { entities: [{ id: "${entity}", type: "field", data: { name: "name" }, provenance: [] }] }
    } }]
    export const contracts = { "field-has-description": ${JSON.stringify(rule)} }
  `)
  const enabled = { severity: "error" }
  for (const rule of [{ ...enabled, exceptions: [{ entity, reason: "Review in progress." }] }, { severity: "off" }]) {
    await configure(rule)
    await buildSite(root)
    assert.equal((await check(root, { changed: true })).scope.mode, "changed")
    await configure(enabled)
    const report = await check(root, { changed: true })
    assert.deepEqual(report.scope, { mode: "all", reason: "Documentation contract configuration changed." })
    assert.equal(report.status, "fail")
    assert.deepEqual(report.findings.map(finding => [finding.entity, finding.waived]), [[entity, undefined]])
  }
})
