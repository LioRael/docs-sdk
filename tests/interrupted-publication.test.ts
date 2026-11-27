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
