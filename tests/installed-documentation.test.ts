import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { execute, parseCommand } from "@docs-sdk-dev/cli"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"

test("installed export batches share evidence only across matching installations", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk", "installed-batch-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function install(consumer: string, version: string) {
    const source = join(root, "producer-" + version)
    await mkdir(join(source, "content"), { recursive: true })
    const software = { name: "test-guide", version }
    await writeFile(join(source, "package.json"), JSON.stringify(software))
    await writeFile(
      join(source, "content", "intro.md"),
      "---\nscope: docs\n---\n# Intro\n\nGuide version " + version,
    )
    const output = join(root, consumer, "node_modules", software.name)
    const publication = await publishDocumentation({
      root: source,
      output: join(output, "docs"),
      exports: { intro: { scope: "docs", id: "intro" } },
    })
    await writeFile(
      join(output, "package.json"),
      JSON.stringify({
        ...software,
        docsSdk: {
          schemaVersion: 1,
          distribution: "embedded",
          inventoryRevision: publication.inventoryRevision,
        },
      }),
    )
  }
  await install(".", "1.0.0")
  await install("apps/private", "2.0.0")
  await mkdir(join(root, "apps/shared"), { recursive: true })
  const batch = {
    from: [".", "apps/shared", "apps/private"],
    view: "sources",
    queries: [{ package: "test-guide", export: "intro" }],
  }
  const request = parseCommand("context", ["--batch", JSON.stringify(batch)])!
  const response = await execute(root, request, ["read"], false)
  assert.equal(response.status, "ok", JSON.stringify(response.diagnostics))
  const { consumers, evidence } = response.result as {
    consumers: { results: number[]; installations: { name: string; version: string }[] }[]
    evidence: { markdown: string }[]
  }
  assert.deepEqual(
    consumers.map(({ results }) => results),
    [[0], [0], [1]],
  )
  assert.deepEqual(
    consumers.map(
      ({ installations }) => installations.find(({ name }) => name === "test-guide")?.version,
    ),
    ["1.0.0", "1.0.0", "2.0.0"],
  )
  assert.match(evidence[0]!.markdown, /Guide version 1.0.0/)
  assert.match(evidence[1]!.markdown, /Guide version 2.0.0/)
  assert.throws(() => parseCommand("context", ["--intent", "retired"]), /Unknown option/)
  const invalid = await execute(
    root,
    {
      operation: "docs.context",
      input: { batch: { ...batch, queries: [{ package: "test-guide" }] } },
    },
    ["read"],
    false,
  )
  assert.notEqual(invalid.status, "ok")
})

test("an installed publication serves recorded checks and the runnable source of its pinned example", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk", "installed-evidence-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = join(root, "producer")
  const installed = join(root, "node_modules", "counter-guides")
  await cp("examples/runtime/content", join(source, "content"), { recursive: true })
  await cp("examples/runtime/docs.config.ts", join(source, "docs.config.ts"))
  const software = { name: "counter-guides", version: "1.0.0", type: "module" }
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
    }),
  )
  const opened = await discoverDocumentation(root, "counter-guides", { projectRoot: root })
  assert.equal(opened.status, "opened")
  if (opened.status !== "opened") return
  const example = await opened.readExport("counter")
  assert.equal(example.status, "exact")
  if (example.status !== "exact") return
  assert.equal(example.kind, "entity")
  assert.equal(example.inventoryRevision, release.inventoryRevision)
  assert.equal(Object.keys((example.value.data as { files: object }).files).length, 3)
  const evidence = await opened.evidenceFor("counter")
  assert.equal(evidence.status, "exact")
  assert.deepEqual(
    evidence.checks.map((c) => [c.check, c.outcome]),
    ["build", "smoke", "accessibility", "screenshot"].map((kind) => [kind, "passed"]),
  )
})
