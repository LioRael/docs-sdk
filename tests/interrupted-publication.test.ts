import test from "node:test"
import assert from "node:assert/strict"
import { promisify } from "node:util"
import { execFile, fork } from "node:child_process"
import { once } from "node:events"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "../packages/cli/src/operations.ts"
import { verifySite } from "../packages/cli/src/artifacts.ts"
import { publicationHistory } from "../packages/cli/src/publications.ts"

const execFileAsync = promisify(execFile)

test("static publication survives writer termination and can be replayed from the original source bytes", { timeout: 60_000 }, async t => {
  const scratch = resolve(".docs-sdk")
  await mkdir(scratch, { recursive: true })
  const parent = await mkdtemp(resolve(scratch, "interrupted-site-"))
  t.after(() => rm(parent, { recursive: true, force: true }))
  const root = resolve(parent, "original"), fresh = resolve(parent, "fresh")
  const file = "content/pages/guide/start.md"
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "content/project.ts"), "export const collections = () => ({})")
  await writeFile(resolve(root, file), "# Start\n\nOriginal edition.")
  await mkdir(fresh)
  await cp(resolve(root, "content"), resolve(fresh, "content"), { recursive: true })
  const prior = await buildSite(root)
  await writeFile(resolve(root, file), "# Start\n\nNew edition.")
  const writer = fork(new URL("./fixtures/interrupt-store-publication.mjs", import.meta.url), [root, "--site"],
    { execArgv: [], stdio: ["ignore", "ignore", "inherit", "ipc"] })
  t.after(() => { if (writer.exitCode === null && writer.signalCode === null) writer.kill("SIGKILL") })
  const exit = once(writer, "exit")
  assert.deepEqual(await Promise.race([once(writer, "message"), exit]), ["before-pointer", undefined])
  writer.kill("SIGKILL")
  await exit
  assert.equal((await publicationHistory(root)).active, prior.buildRevision)
  await verifySite(root, { expectedRevision: prior.inventoryRevision })
  assert.match(await readFile(resolve(root, "dist/site/index.html"), "utf8"), /Original edition/)
  const replay = await buildSite(fresh)
  assert.equal(replay.buildRevision, prior.buildRevision)
  assert.equal(replay.inventoryRevision, prior.inventoryRevision)
  await cp(resolve(root, file), resolve(fresh, file))
  const changed = await buildSite(fresh)
  assert.notEqual(changed.inventoryRevision, prior.inventoryRevision)
  await verifySite(fresh, { expectedRevision: changed.inventoryRevision })
  assert.match(await readFile(resolve(fresh, "dist/site/index.html"), "utf8"), /New edition/)
})

test("two fresh CLI processes can publish different titles from one source snapshot", async t => {
  const scratch = resolve(".docs-sdk")
  await mkdir(scratch, { recursive: true })
  const root = await mkdtemp(resolve(scratch, "external-build-input-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "content/pages/guide/start.md"), "# Welcome")
  await writeFile(resolve(root, "content/project.ts"), 'export const collections = () => ({})\nexport const site = { title: process.env.SITE_TITLE }')
  const run = async (title: string) => {
    const { stdout } = await execFileAsync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root],
      { env: { ...process.env, SITE_TITLE: title } })
    const published = JSON.parse(stdout)
    const manifest = JSON.parse(await readFile(resolve(root, "dist/site/manifest.json"), "utf8"))
    assert.ok((await readFile(resolve(root, "dist/site/index.html"), "utf8")).includes(title))
    return { source: manifest.snapshot.revision, build: published.buildRevision, inventory: published.inventoryRevision }
  }
  const first = await run("Winter Almanac")
  const second = await run("Spring Almanac")
  assert.match(first.source, /^[a-f0-9]{64}$/)
  assert.equal(second.source, first.source)
  assert.notEqual(second.build, first.build)
  assert.notEqual(second.inventory, first.inventory)
  assert.deepEqual(await run("Winter Almanac"), first)
})

test("semantic impact re-evaluates provider facts, assets and site settings when captured files are unchanged", async t => {
  const scratch = resolve(".docs-sdk")
  await mkdir(scratch, { recursive: true })
  const root = await mkdtemp(resolve(scratch, "live-impact-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "content/pages/guide/start.md"), "# Start")
  await writeFile(resolve(root, "content/project.ts"), `
    export const collections = () => ({})
    export const site = { title: process.env.SITE_TITLE }
    export const providers = [{ id: "feed", revision: "1", collect() {
      const value = process.env.FEED_STATE
      if (value === "unavailable") throw new Error("Feed unavailable")
      return { entities: [{ id: "schema:feed", type: "schema", data: value, provenance: [] }],
        assets: [{ path: "feed.txt", bytes: new TextEncoder().encode(value) }] }
    } }]
  `)
  async function run(command: string[], title: string, fact: string) {
    const { stdout } = await execFileAsync(process.execPath, [resolve("packages/cli/dist/cli.js"), ...command, "--root", root],
      { env: { ...process.env, SITE_TITLE: title, FEED_STATE: fact } })
    return JSON.parse(stdout)
  }
  await run(["build"], "Atlas", "old")
  assert.equal((await run(["impact"], "Atlas", "old")).recommendation, "none")
  const facts = await run(["impact"], "Atlas", "new")
  assert.deepEqual(facts.changes, [])
  assert.equal(facts.recommendation, "rebuild-affected")
  assert.ok(facts.entities.schema.some((item: { change: string }) => item.change === "modified"))
  assert.deepEqual(facts.providerAssets, ["feed.txt"])
  const site = await run(["impact"], "New atlas", "old")
  assert.deepEqual(site.changes, [])
  assert.equal(site.presentationChanged, true)
  assert.equal(site.recommendation, "rebuild-all")
  assert.equal((await run(["impact", "--files"], "New atlas", "new")).recommendation, "none")
  const unavailable = await run(["impact"], "Atlas", "unavailable")
  assert.deepEqual([unavailable.mode, unavailable.coverage, unavailable.recommendation], ["files", "conservative", "rebuild-all"])
  const path = resolve(root, "dist/site/manifest.json")
  const legacy = JSON.parse(await readFile(path, "utf8"))
  delete legacy.snapshot.presentationRevision
  await writeFile(path, JSON.stringify(legacy))
  const older = await run(["impact"], "Atlas", "old")
  assert.equal(older.coverage, "conservative")
  assert.equal(older.recommendation, "rebuild-all")
  assert.ok(older.unchecked.includes("site configuration in the older baseline"))
})

test("semantic impact reports changes confined to published provider diagnostics", async t => {
  const scratch = resolve(".docs-sdk")
  await mkdir(scratch, { recursive: true })
  const root = await mkdtemp(resolve(scratch, "receipt-impact-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "content/pages/guide/start.md"), "# Start")
  await writeFile(resolve(root, "content/project.ts"), `
    export const collections = () => ({})
    export const providers = [{ id: "catalog", revision: "1", collect() {
      return { entities: [], diagnostics: process.env.CATALOG_STATUS === "pending"
        ? [{ severity: "warning", code: "CATALOG_PENDING", message: "Awaiting upstream update." }] : [] }
    } }]`)
  async function run(command: string[], status: string) {
    const { stdout } = await execFileAsync(process.execPath, [resolve("packages/cli/dist/cli.js"), ...command, "--root", root],
      { env: { ...process.env, CATALOG_STATUS: status } })
    return JSON.parse(stdout)
  }
  await run(["build"], "ready")
  const report = await run(["impact"], "pending")
  assert.deepEqual(report.changes, [])
  assert.deepEqual(report.entities, {})
  assert.deepEqual(report.providerAssets, [])
  assert.deepEqual(report.providerReceipts, ["catalog"])
  assert.equal(report.recommendation, "rebuild-affected")
  await run(["build"], "pending")
  const current = await run(["impact"], "pending")
  assert.deepEqual(current.providerReceipts, [])
  assert.equal(current.recommendation, "none")
})

test("semantic impact distinguishes changed contract findings with identical warning totals", async t => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/contract-impact-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "content/pages/guide/start.md"), "# Start")
  await writeFile(resolve(root, "content/project.ts"), `
    export const collections = () => ({})
    export const contractRules = [{ id: "approval", description: "Require editorial approval", appliesTo: "document", severity: "warning",
      check() { return process.env.APPROVAL_MESSAGE } }]
  `)
  async function run(command: string[], message: string) {
    const { stdout } = await execFileAsync(process.execPath, [resolve("packages/cli/dist/cli.js"), ...command, "--root", root],
      { env: { ...process.env, APPROVAL_MESSAGE: message } })
    return JSON.parse(stdout)
  }
  await run(["build"], "Awaiting legal review")
  for (const command of [["impact"], ["impact", "--against", "dist/site"]]) {
    const report = await run(command, "Awaiting editorial review")
    assert.equal(report.contractsChanged, true)
    assert.equal(report.recommendation, "rebuild-affected")
    assert.deepEqual(report.entities, {})
  }
  await run(["build"], "Awaiting editorial review")
  const current = await run(["impact"], "Awaiting editorial review")
  assert.equal(current.contractsChanged, false)
  assert.equal(current.recommendation, "none")
})
