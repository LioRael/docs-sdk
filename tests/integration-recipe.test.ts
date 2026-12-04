import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { execute, parseCommand } from "@docs-sdk-dev/cli"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"
import { captureDocumentationLock, verifyDocumentationLock } from "@docs-sdk-dev/linker/lock"
import { compareIntegrationLocks, resolveIntegration } from "@docs-sdk-dev/linker"

test("a third-party guide links two installed packages, public exports and a replayable receipt", async (t) => {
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
    const release = await publishDocumentation({
      root: src,
      output: join(root, "node_modules", name, "docs"),
      exports: { usage: { scope: "guide", id: "use" } },
    })
    const docsSdk = {
      schemaVersion: 1,
      distribution: "embedded",
      inventoryRevision: release.inventoryRevision,
    }
    await install(root, name, "2.1.0", { docsSdk, ...extra })
    return docsSdk
  }
  await publish("router", "Open the router.")
  await install(root, "db", "1.4.0")
  const recipe = {
    intent: "route-to-db",
    guide: "usage",
    requires: { router: { version: "^2", exports: ["usage"] }, db: { version: "^1" } },
  }
  const docsSdk = await publish("router-db-guide", "Bind the db client to the request.", {
    docsSdkIntegrations: [recipe],
  })
  const from = join(root, "apps/web/src")
  await mkdir(from, { recursive: true })
  const options = { providers: ["router-db-guide"] }
  const lookup = () => resolveIntegration(from, recipe.intent, options)
  const result = await lookup()
  assert.equal(result.status, "exact")
  const request = parseCommand("context", [
    "--intent",
    recipe.intent,
    "--provider",
    "router-db-guide",
    "--from",
    "apps/web/src",
  ])!
  assert.deepEqual((await execute(root, request, ["read"], false)).result, result)
  assert.match(result.guide.value.markdown, /Bind the db client/)
  assert.deepEqual(
    result.lock.pins.map((p) => p.name),
    ["db", "router", "router-db-guide"],
  )
  const selection = { packages: ["router"], intents: [recipe.intent] }
  const locked = await captureDocumentationLock(from, selection, options)
  assert.equal(locked.status, "locked")
  const portable = JSON.parse(JSON.stringify(locked.lock))
  assert.equal(
    (await verifyDocumentationLock(from, portable, selection, options)).status,
    "verified",
  )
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
  assert.deepEqual(miss.gaps, [
    { package: "db", reason: "version-conflict", wanted: "^1", actual: "2.0.0" },
  ])
  const shared = await resolveIntegration(root, recipe.intent, options)
  assert.equal(shared.status, "exact")
  assert.deepEqual(shared.lock, previous)
  const batch = {
    from: [".", "apps/web/src"],
    queries: [
      { package: "router", export: "usage" },
      { intent: recipe.intent, providers: ["router-db-guide"] },
    ],
  }
  const batchRequest = parseCommand("context", ["--batch", JSON.stringify(batch)])!
  const fleet = (await execute(root, batchRequest, ["read"], false)).result as {
    consumers: { from: string; results: number[] }[]
    evidence: unknown[]
  }
  assert.deepEqual(fleet.consumers, [
    { from: ".", results: [0, 1] },
    { from: "apps/web/src", results: [0, 2] },
  ])
  assert.deepEqual(fleet.evidence, [
    (await execute(root, { operation: "docs.context", input: batch.queries[0] }, ["read"], false))
      .result,
    shared,
    miss,
  ])
  const sources = (
    await execute(
      root,
      { operation: "docs.context", input: { batch: { ...batch, view: "sources" } } },
      ["read"],
      false,
    )
  ).result as {
    consumers: { installations: { name: string; manifest: string; version: string }[] }[]
    evidence: [{ markdown: string; provenance: unknown }, { lock: unknown }, unknown]
  }
  assert.deepEqual(
    sources.consumers.map((consumer) => consumer.installations.find((read) => read.name === "db")),
    [
      { from: ".", name: "db", manifest: "node_modules/db/package.json", version: "1.4.0" },
      {
        from: "apps/web/src",
        name: "db",
        manifest: "apps/web/node_modules/db/package.json",
        version: "2.0.0",
      },
    ],
  )
  assert.equal(
    sources.evidence[0].markdown,
    (fleet.evidence[0] as typeof result.guide).value.markdown,
  )
  assert.deepEqual(
    sources.evidence[0].provenance,
    (fleet.evidence[0] as typeof result.guide).value.provenance,
  )
  assert.deepEqual(sources.evidence[1].lock, shared.status === "exact" && shared.lock)
  assert.deepEqual(sources.evidence[2], miss)
  for (const invalid of [
    { from: [], queries: batch.queries },
    { from: [".."], queries: batch.queries },
    { from: ["."], queries: [{ package: "router" }] },
  ]) {
    const response = await execute(
      root,
      { operation: "docs.context", input: { batch: invalid } },
      ["read"],
      false,
    )
    assert.notEqual(response.status, "ok")
    assert.equal(response.result, undefined)
  }
  const withExamples = { ...recipe, examples: ["usage"] }
  await install(root, "router-db-guide", "2.1.0", { docsSdk, docsSdkIntegrations: [withExamples] })
  const exampleResult = await resolveIntegration(root, recipe.intent, options)
  assert.equal(exampleResult.status, "exact")
  assert.deepEqual(
    exampleResult.examples?.map((e) => [
      e.content.export,
      e.content.inventoryRevision,
      e.evidence.status,
    ]),
    [["usage", docsSdk.inventoryRevision, "published-content"]],
  )
  const metadata = exampleResult.examples![0]!.evidence
  assert.equal(metadata.status, "published-content")
  assert.equal(metadata.mode, "markdown")
  assert.ok(metadata.provenance.some((source) => source.source === "content/pages/guide/use.md"))
  assert.match(metadata.contentSha256, /^[a-f0-9]{64}$/)
  assert.equal(compareIntegrationLocks(previous, exampleResult.lock).recipeChanged, true)
  await install(root, "router-db-guide", "2.1.0", {
    docsSdk,
    docsSdkIntegrations: [{ ...recipe, examples: ["retired-example"] }],
  })
  assert.deepEqual((await resolveIntegration(root, recipe.intent, options)).gaps, [
    { package: "router-db-guide", export: "retired-example", reason: "not-found" },
  ])
  await install(root, "router-db-guide", "2.1.0", {
    docsSdk,
    docsSdkIntegrations: [recipe, recipe],
  })
  assert.equal((await resolveIntegration(root, recipe.intent, options)).status, "ambiguous")
})

test("an installed recipe serves recorded checks and the runnable source of its pinned example", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk", "recipe-evidence-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = join(root, "producer")
  const installed = join(root, "node_modules", "counter-recipes")
  await cp("examples/runtime/content", join(source, "content"), { recursive: true })
  await cp("examples/runtime/docs.config.ts", join(source, "docs.config.ts"))
  const software = { name: "counter-recipes", version: "1.0.0", type: "module" }
  await writeFile(join(source, "package.json"), JSON.stringify(software))
  const release = await publishDocumentation({
    root: source,
    output: join(installed, "docs"),
    exports: {
      tutorial: { scope: "examples", id: "solid-counter" },
      counter: { entity: "example:solid/counter" },
    },
  })
  await writeFile(
    join(installed, "package.json"),
    JSON.stringify({
      ...software,
      docsSdk: {
        schemaVersion: 1,
        distribution: "embedded",
        inventoryRevision: release.inventoryRevision,
      },
      docsSdkIntegrations: [
        {
          intent: "build-counter",
          guide: "tutorial",
          requires: { "counter-recipes": { version: "^1" } },
          examples: ["counter"],
        },
      ],
    }),
  )
  const result = await resolveIntegration(root, "build-counter", {
    projectRoot: root,
    providers: ["counter-recipes"],
  })
  assert.equal(result.status, "exact")
  const example = result.examples![0]!
  assert.equal(example.content.kind, "entity")
  assert.equal(example.content.inventoryRevision, release.inventoryRevision)
  assert.equal(Object.keys((example.content.value.data as { files: object }).files).length, 3)
  assert.equal(example.evidence.status, "exact")
  assert.deepEqual(
    example.evidence.checks.map((c) => [c.check, c.outcome]),
    ["build", "smoke", "accessibility", "screenshot"].map((kind) => [kind, "passed"]),
  )
})
