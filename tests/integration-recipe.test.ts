import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { execute, parseCommand } from "@docs-sdk-dev/cli"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"
import { captureDocumentationLock, verifyDocumentationLock } from "@docs-sdk-dev/linker/lock"
import { compareIntegrationLocks, resolveIntegration } from "@docs-sdk-dev/linker"

test("a third-party guide links two installed packages, public exports and a replayable receipt", async t => {
  const root = await mkdtemp(join(tmpdir(), "docs-recipe-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const install = async (dir: string, name: string, version: string, extra = {}) => {
    const pkg = join(dir, "node_modules", name)
    await mkdir(pkg, { recursive: true })
    await writeFile(join(pkg, "package.json"), JSON.stringify({ name, version, ...extra }))
    return pkg
  }
  async function publish(name: string, body: string, extra = {}) {
    const src = join(root, "sources", name)
    await mkdir(join(src, "content/pages/guide"), { recursive: true })
    await writeFile(join(src, "package.json"), JSON.stringify({ name, version: "2.1.0" }))
    await writeFile(join(src, "content/pages/guide/use.md"), "# Usage\n\n" + body)
    const release = await publishDocumentation({ root: src, output: join(root, "node_modules", name, "docs"),
      exports: { usage: { scope: "guide", id: "use" } } })
    const docsSdk = { schemaVersion: 1, distribution: "embedded", inventoryRevision: release.inventoryRevision }
    await install(root, name, "2.1.0", { docsSdk, ...extra })
    return docsSdk
  }
  await publish("router", "Open the router.")
  await install(root, "db", "1.4.0")
  const recipe = { intent: "route-to-db", guide: "usage", requires: { router: { version: "^2", exports: ["usage"] }, db: { version: "^1" } } }
  const docsSdk = await publish("router-db-guide", "Bind the db client to the request.", { docsSdkIntegrations: [recipe] })
  const from = join(root, "apps/web/src")
  await mkdir(from, { recursive: true })
  const options = { providers: ["router-db-guide"] }
  const lookup = () => resolveIntegration(from, recipe.intent, options)
  const result = await lookup()
  assert.equal(result.status, "exact")
  const request = parseCommand("context", ["--intent", recipe.intent, "--provider", "router-db-guide", "--from", "apps/web/src"])!
  assert.deepEqual((await execute(root, request, ["read"], false)).result, result)
  assert.match(result.guide.value.markdown, /Bind the db client/)
  assert.deepEqual(result.lock.pins.map(p => p.name), ["db", "router", "router-db-guide"])
  const selection = { packages: ["router"], intents: [recipe.intent] }
  const locked = await captureDocumentationLock(from, selection, options)
  assert.equal(locked.status, "locked")
  const portable = JSON.parse(JSON.stringify(locked.lock))
  assert.equal((await verifyDocumentationLock(from, portable, selection, options)).status, "verified")
  const previous = JSON.parse(JSON.stringify(result.lock))
  await install(join(root, "apps/web"), "db", "1.8.0")
  const drift = await verifyDocumentationLock(from, portable, selection, options)
  assert.equal(drift.status, "stale")
  assert.deepEqual(drift.fields, ["integrations"])
  const next = await lookup()
  assert.equal(next.status, "exact")
  assert.equal(compareIntegrationLocks(previous, next.lock).changed[0]?.after?.version, "1.8.0")
  await install(join(root, "apps/web"), "db", "2.0.0")
  const miss = await lookup()
  assert.equal(miss.status, "no-applicable-guide")
  assert.deepEqual((await execute(root, request, ["read"], false)).result, miss)
  assert.deepEqual(miss.gaps, [{ package: "db", reason: "version-conflict", wanted: "^1", actual: "2.0.0" }])
  const shared = await resolveIntegration(root, recipe.intent, options)
  assert.equal(shared.status, "exact")
  assert.deepEqual(shared.lock, previous)
  await install(root, "router-db-guide", "2.1.0", { docsSdk, docsSdkIntegrations: [recipe, recipe] })
  assert.equal((await resolveIntegration(root, recipe.intent, options)).status, "ambiguous")
})
