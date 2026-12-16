import assert from "node:assert/strict"
import test from "node:test"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSemanticIndex } from "@docs-sdk-dev/core"
import { check } from "../packages/cli/src/check.ts"
import { capture, digest, loadProject } from "../packages/node/src/project.ts"
import { buildSite, execute } from "../packages/cli/src/operations.ts"

test("contract checks pin their source snapshot and compare a verified older publication", async (t) => {
  const { execFileSync } = await import("node:child_process")
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js")
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js")
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "pinned-check-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const config = resolve(root, "docs.config.ts")
  const configure = (description: string) =>
    writeFile(
      config,
      `import { defineSource } from "@docs-sdk-dev/core/sources"

    export default { sources: [defineSource({ sourceId: "fields", implementationRevision: "1", load() { return {
      facts: [{ id: "field:items/Item#name", type: "field",
        data: { name: "name", description: ${JSON.stringify(description)} }, provenance: [] }]
    } } })] }
  `,
    )
  await configure("The item name.")
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim()
  git("init", "-q", "-b", "main")
  git("add", "docs.config.ts")
  git("-c", "user.name=Docs", "-c", "user.email=docs@example.invalid", "commit", "-qm", "base")
  const before = await buildSite(root)
  await configure("")
  const current = await buildSite(root)
  assert.deepEqual((await check(root, { changed: true })).findings, [])
  const against = "dist/revisions/" + before.buildRevision
  const inputs = {
    against,
    baselinePin: before.inventoryRevision,
    expectedSnapshot: current.snapshotRevision,
  }
  const cli = resolve("packages/cli/dist/cli.js")
  const report = JSON.parse(
    execFileSync(
      process.execPath,
      [
        cli,
        "check",
        "--against",
        against,
        "--baseline-pin",
        inputs.baselinePin,
        "--expected-snapshot",
        inputs.expectedSnapshot,
        "--root",
        root,
      ],
      { encoding: "utf8" },
    ),
  ) as {
    snapshotRevision: string
    baseline: unknown
    scope: { mode: string }
    findings: { contract: string }[]
  }
  assert.equal(report.snapshotRevision, current.snapshotRevision)
  assert.deepEqual(report.baseline, {
    snapshot: before.snapshotRevision,
    buildRevision: before.buildRevision,
    inventoryRevision: before.inventoryRevision,
    directory: against,
  })
  assert.equal(report.scope.mode, "changed")
  const gitReport = JSON.parse(
    execFileSync(
      process.execPath,
      [cli, "context", "--changed", "--base", "main", "--root", root],
      { encoding: "utf8" },
    ),
  ) as { baseCommit: string; baseline: unknown; findings: unknown[] }
  assert.equal(gitReport.baseCommit, git("rev-parse", "HEAD"))
  assert.deepEqual(gitReport.baseline, report.baseline)
  assert.deepEqual(gitReport.findings, report.findings)
  const unknown = await check(root, { changed: true, base: "unknown-ref" })
  assert.equal(unknown.scope.mode, "all")
  assert.match(unknown.scope.reason!, /could not resolve/)
  assert.deepEqual(
    report.findings.map((finding: { contract: string }) => finding.contract),
    ["field-has-description"],
  )

  const client = new Client({ name: "contract-check-review", version: "1" })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [cli, "mcp", "--advanced", "--root", root],
      }),
    )
    await client.listTools()
    const review = (extra: Record<string, unknown> = {}) =>
      client.callTool({ name: "contracts_check", arguments: { ...inputs, ...extra } })
    const response = await review()
    assert.equal(response.isError, false, JSON.stringify(response.content))
    assert.deepEqual(response.structuredContent, report)
    for (const [extra, code] of [
      [{ baselinePin: undefined }, "DOCS_OPERATION_INPUT"],
      [{ baselinePin: current.inventoryRevision }, "DOCS_ARTIFACT_INTEGRITY"],
    ] as const) {
      const result = await review(extra)
      assert.equal(result.isError, true)
      assert.match(JSON.stringify(result.content), new RegExp(code))
    }
    await writeFile(config, 'throw new Error("Unreviewed configuration was loaded.")')
    const stale = await review()
    assert.equal(stale.isError, true)
    assert.match(JSON.stringify(stale.content), /DOCS_PLAN_STALE/)
    await configure("")
    await writeFile(resolve(root, against, "dependencies.json"), "{}")
    const damaged = await review()
    assert.equal(damaged.isError, true)
    assert.match(JSON.stringify(damaged.content), /DOCS_ARTIFACT_INTEGRITY/)
  } finally {
    await client.close()
  }
})

test("CLI and MCP page through one findings report and reject drift in live results", async (t) => {
  const { spawnSync } = await import("node:child_process")
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js")
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js")
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "contract-pages-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, ".docs-sdk"))
  const live = resolve(root, ".docs-sdk/live.txt")
  await writeFile(live, "")
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"

    import { readFile } from "node:fs/promises"
    export default {
      contracts: { "field-has-description": { severity: "error", exceptions: [{ entity: "field:a", reason: "Internal field." }] } },
      sources: [defineSource({ sourceId: "fields", implementationRevision: "1", async load() {
        const description = await readFile(new URL("./.docs-sdk/live.txt", import.meta.url), "utf8")
        return { facts: ["a", "b", "c"].map((name) => ({
          id: "field:" + name, type: "field", data: { name, description: name === "c" ? description : "" },
          provenance: [{ source: "docs.config.ts" }],
        })) }
      } })],
    }
  `,
  )
  const cli = resolve("packages/cli/dist/cli.js")
  const first = spawnSync(process.execPath, [cli, "check-page", '{"limit":1}', "--root", root], {
    encoding: "utf8",
  })
  assert.equal(first.status, 1)
  assert.ok(first.stdout, first.stderr)
  const page = JSON.parse(first.stdout) as {
    status: string
    checked: number
    total: number
    summary: unknown
    findings: { waived?: string; evidence?: unknown }[]
    snapshotRevision: string
    reportRevision: string
    nextCursor?: string
  }
  assert.equal(page.status, "fail")
  assert.equal(page.checked, 3)
  assert.equal(page.total, 3)
  assert.deepEqual(page.summary, { errors: 2, warnings: 0, waived: 1 })
  assert.equal(page.findings[0]?.waived, "Internal field.")
  assert.deepEqual(page.findings[0]?.evidence, [{ source: "docs.config.ts" }])

  const client = new Client({ name: "contract-pages", version: "1" })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [cli, "mcp", "--advanced", "--root", root],
      }),
    )
    await client.listTools()
    const next = { expectedSnapshot: page.snapshotRevision, cursor: page.nextCursor, limit: 2 }
    const fetchPage = (args: Record<string, unknown>) =>
      client.callTool({ name: "contracts_check_page", arguments: args })
    const second = await fetchPage(next)
    assert.equal(second.isError, false, JSON.stringify(second.content))
    const { findings, reportRevision, summary, nextCursor } =
      second.structuredContent as typeof page
    assert.equal(reportRevision, page.reportRevision)
    assert.deepEqual(summary, page.summary)
    assert.equal(nextCursor, undefined)
    const full = await check(root)
    assert.deepEqual([...page.findings, ...findings], full.findings)
    const unpinned = await fetchPage({ cursor: page.nextCursor })
    assert.equal(unpinned.isError, true)
    assert.match(JSON.stringify(unpinned.content), /DOCS_OPERATION_INPUT/)

    await writeFile(live, "This field now has a description.")
    assert.equal((await capture(root)).revision, page.snapshotRevision)
    const stale = await fetchPage(next)
    assert.equal(stale.isError, true)
    assert.match(JSON.stringify(stale.content), /DOCS_CHECK_CURSOR/)

    await writeFile(
      resolve(root, "docs.config.ts"),
      'throw new Error("Unreviewed configuration was loaded.")',
    )
    const changed = await fetchPage(next)
    assert.equal(changed.isError, true)
    assert.match(JSON.stringify(changed.content), /DOCS_PLAN_STALE/)
  } finally {
    await client.close()
  }
})

test("changed checks run all rules without a baseline and still report invalid baseline data", async (t) => {
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "first-contract-check-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"

    export default {
      sources: [defineSource({ sourceId: "fields", implementationRevision: "1", load() { return {
        facts: [{ id: "field:items/Item#name", type: "field", data: { name: "name" }, provenance: [] }]
      } } })],
      contracts: { "field-has-description": { severity: "error" } }
    }
  `,
  )
  const full = await check(root)
  assert.equal(full.status, "fail")
  const first = await check(root, { changed: true })
  assert.equal(first.scope.mode, "all")
  assert.match(first.scope.reason!, /baseline/i)
  assert.deepEqual(first.findings, full.findings)
  const out = resolve(root, "dist/site")
  await mkdir(out, { recursive: true })
  await writeFile(
    resolve(out, "manifest.json"),
    '{"schemaVersion":1,"buildRevision":"legacy","documents":[]}',
  )
  const legacy = await execute(root, { operation: "contracts.check", input: { changed: true } }, [
    "read",
  ])
  assert.equal(legacy.status, "ok")
  assert.deepEqual(legacy.result, first)
  await writeFile(resolve(out, "manifest.json"), "{invalid")
  await assert.rejects(check(root, { changed: true }), SyntaxError)
})

test("changed checks include unchanged pages whose referenced facts or source evidence changed", async (t) => {
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "pinned-contract-check-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pages = resolve(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  const target = "fragment:policy"
  const configure = (value: string, revision: string) =>
    writeFile(
      resolve(root, "docs.config.ts"),
      `import { defineSource } from "@docs-sdk-dev/core/sources"

    export default { sources: [defineSource({ sourceId: "policy", implementationRevision: "1", load() {
      return { facts: [{ id: "${target}", type: "fragment", data: { value: "${value}" },
        provenance: [{ source: "policy.md", revision: "${revision}" }] }] }
    } })] }
  `,
    )
  await configure("Original", "one")
  const definition = await loadProject(root, await capture(root))
  const { index } = buildSemanticIndex([], { digest, entities: definition.entities })
  const revision = index.entities.find((entity) => entity.id === target)!.variants[0]!.revision
  await writeFile(
    resolve(pages, "intro.md"),
    `---\nreferences:\n  - object: ${target}\n    pin: {variant: "${target}", domain: variant, version: 1, revision: "${revision}"}\n---\n\n# Intro\n\nRead the policy.`,
  )
  await buildSite(root)
  assert.deepEqual((await check(root, { changed: true })).findings, [])
  for (const [value, sourceRevision] of [
    ["Updated", "one"],
    ["Original", "two"],
  ] as const) {
    await configure(value, sourceRevision)
    const report = await check(root, { changed: true })
    assert.equal(report.scope.mode, "changed")
    assert.deepEqual(
      report.findings.filter((finding) => finding.contract === "reference-current"),
      (await check(root)).findings.filter((finding) => finding.contract === "reference-current"),
    )
    assert.ok(
      report.findings.some(
        (finding) =>
          finding.contract === "reference-current" && finding.entity === "document:guide/intro",
      ),
    )
    assert.ok(report.affected?.includes("document:guide/intro"))
  }
})

test("project graph contracts inspect outgoing relation types and gate the candidate build", async (t) => {
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "graph-contract-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const name of ["src", "content", "docs.config.ts"])
    await cp("examples/content/" + name, resolve(root, name), { recursive: true })
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  const config = resolve(root, "docs.config.ts")
  const source = await readFile(config, "utf8")
  assert.equal((await check(root)).status, "pass")
  const article = resolve(root, "content/sources/help.json")
  const original = await readFile(article, "utf8")
  const tree = JSON.parse(original) as { blocks: { blockId?: string }[] }
  tree.blocks = tree.blocks.filter((block: { blockId?: string }) => block.blockId !== "endpoint")
  await writeFile(article, JSON.stringify(tree))
  const report = await check(root, { changed: true })
  assert.equal(report.scope.mode, "all")
  assert.equal(report.status, "fail")
  assert.ok(
    report.findings.some(
      (item) => item.contract === "help-cites-api" && item.entity.includes("#instructions"),
    ),
  )
  const validation = await execute(root, { operation: "docs.validate" }, ["read"])
  assert.ok(validation.diagnostics.some((item) => item.code === "DOCS_CONTRACT_FAILED"))
  await assert.rejects(buildSite(root), { code: "DOCS_CONTRACT_FAILED" })
  await writeFile(article, original)
  await writeFile(config, source.replace('id: "help-cites-api"', 'id: "reference-current"'))
  await assert.rejects(check(root), { code: "DOCS_CONTRACT_CONFIG" })
})

test("changed checks compare and validate the same graph from a live provider", async (t) => {
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "live-contract-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content"))
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"

    let calls = 0
    export const collections = () => ({})
    export const sources = [defineSource({ sourceId: "live", implementationRevision: "1", load() {
      const description = ++calls % 2 === 0 ? "" : "The item name."
      return { facts: [{ id: "field:items/Item#name", type: "field", data: { name: "name", description }, provenance: [] }] }
    } })]
    export const contracts = { "field-has-description": { severity: "error" } }

export default { collections: Object.values(collections()), sources, contracts }
`,
  )
  const baseline = await buildSite(root)
  const report = await check(root, { changed: true })
  assert.equal(report.scope.mode, "changed")
  assert.equal(report.status, "fail")
  assert.deepEqual(
    report.findings.map((finding) => [finding.contract, finding.entity]),
    [["field-has-description", "field:items/Item#name"]],
  )
  assert.equal((await check(root, { changed: true })).status, "pass")
  const manifest = JSON.parse(await readFile(resolve(root, "dist/site/manifest.json"), "utf8")) as {
    buildRevision: string
  }
  assert.equal(manifest.buildRevision, baseline.buildRevision)
})

test("changed-only checks detect removed waivers and enabled rules without fact changes", async (t) => {
  const parent = resolve(".docs-sdk")
  await mkdir(parent, { recursive: true })
  const root = await mkdtemp(resolve(parent, "contract-policy-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content"))
  const entity = "field:items/Item#name"
  const configure = (rule: object) =>
    writeFile(
      resolve(root, "docs.config.ts"),
      `import { defineSource } from "@docs-sdk-dev/core/sources"

    export const collections = () => ({})
    export const sources = [defineSource({ sourceId: "fields", implementationRevision: "1", load() {
      return { facts: [{ id: "${entity}", type: "field", data: { name: "name" }, provenance: [] }] }
    } })]
    export const contracts = { "field-has-description": ${JSON.stringify(rule)} }

export default { collections: Object.values(collections()), sources, contracts }
`,
    )
  const enabled = { severity: "error" }
  for (const rule of [
    { ...enabled, exceptions: [{ entity, reason: "Review in progress." }] },
    { severity: "off" },
  ]) {
    await configure(rule)
    await buildSite(root)
    assert.equal((await check(root, { changed: true })).scope.mode, "changed")
    await configure(enabled)
    const report = await check(root, { changed: true })
    assert.deepEqual(report.scope, {
      mode: "all",
      reason: "Documentation contract configuration changed.",
    })
    assert.equal(report.status, "fail")
    assert.deepEqual(
      report.findings.map((finding) => [finding.entity, finding.waived]),
      [[entity, undefined]],
    )
  }
})
