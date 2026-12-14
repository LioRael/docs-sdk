import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { spawnSync } from "node:child_process"
import { resolve } from "node:path"
import { buildSite, execute } from "../packages/cli/src/operations.ts"
import { createMcpServer } from "../packages/cli/src/mcp.ts"
import type { RetrievalCitation } from "@docs-sdk-dev/reader/retrieval"

type ContextResult = {
  results: { markdown: string; truncated: boolean; route: string; citation: RetrievalCitation }[]
}

test("Context resolves the published edition while Check reads current source diagnostics", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/context-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const version of ["v1", "v2"]) {
    const directory = resolve(root, "content/pages/guide/@version=" + version)
    await mkdir(directory, { recursive: true })
    await writeFile(
      resolve(directory, "install.md"),
      "# Install\n\n## Orchard\n\nRun orchard-" +
        version +
        ".\n\n## Unrelated\n\nOther instructions.",
    )
  }
  const before = await buildSite(root)
  const cli = resolve("packages/cli/dist/cli.js")
  const publishedOnly = spawnSync(
    process.execPath,
    [cli, "context", "orchard", '{"version":"v2"}', "--no-project-code", "--root", root],
    { encoding: "utf8" },
  )
  assert.equal(publishedOnly.status, 0, publishedOnly.stderr)
  assert.equal(JSON.parse(publishedOnly.stdout).status, "found")
  const compact = spawnSync(
    process.execPath,
    [
      cli,
      "context",
      "orchard",
      '{"version":"v2"}',
      "--limit",
      "1",
      "--compact",
      "--no-project-code",
      "--root",
      root,
    ],
    { encoding: "utf8" },
  )
  assert.equal(compact.status, 0, compact.stderr)
  const full = JSON.parse(publishedOnly.stdout) as ContextResult & {
    inventoryRevision: string
    context: Record<string, string>
  }
  const focused = JSON.parse(compact.stdout) as typeof full
  assert.equal(focused.inventoryRevision, full.inventoryRevision)
  assert.deepEqual(focused.context, full.context)
  assert.deepEqual(
    focused.results,
    full.results
      .slice(0, 1)
      .map(({ route, markdown, truncated, citation }: ContextResult["results"][number]) => ({
        route,
        markdown,
        truncated,
        citation,
      })),
  )
  assert.ok(Buffer.byteLength(compact.stdout) < Buffer.byteLength(publishedOnly.stdout))
  const compactMiss = await execute(root, {
    operation: "docs.context",
    input: { query: "unmatchable-needle", context: { version: "v3" }, view: "compact" },
  })
  assert.equal(compactMiss.status, "ok")
  assert.match(JSON.stringify(compactMiss.result), /"gaps":/)
  await writeFile(resolve(root, "content/pages/guide/home.md"), "# Garden guide")
  const after = await buildSite(root)
  const fromPage = spawnSync(
    process.execPath,
    [
      cli,
      "context",
      "orchard",
      "--page",
      "https://manual.example/guide/version/v2/install/?pm=pnpm",
      "--root",
      root,
    ],
    { encoding: "utf8" },
  )
  assert.equal(fromPage.status, 0, fromPage.stderr)
  assert.deepEqual(JSON.parse(fromPage.stdout).context, { version: "v2", packageManager: "pnpm" })
  const next = (JSON.parse(fromPage.stdout) as ContextResult).results
  const previous = (JSON.parse(publishedOnly.stdout) as ContextResult).results
  assert.equal(next[0].citation.revision, after.buildRevision)
  assert.equal(previous[0].citation.revision, before.buildRevision)
  assert.deepEqual(next, [
    { ...previous[0], citation: { ...previous[0].citation, revision: after.buildRevision } },
  ])
  const shared = await execute(root, {
    operation: "docs.context",
    input: { query: "orchard", page: "/guide/home/?ctx.version=v1&ctx.product=orchard&pm=bun" },
  })
  assert.equal(shared.status, "ok")
  const answer = shared.result as {
    context: Record<string, string>
    results: { markdown: string }[]
  }
  assert.deepEqual(answer.context, { version: "v1", product: "orchard", packageManager: "bun" })
  assert.match(answer.results[0]!.markdown, /orchard-v1/)
  const cited = await execute(root, {
    operation: "docs.read",
    input: { citation: next[0].citation },
  })
  assert.equal(cited.status, "ok")
  assert.equal((cited.result as { markdown: string }).markdown, next[0].markdown)
  const old = await execute(root, {
    operation: "docs.read",
    input: { citation: previous[0].citation },
  })
  assert.equal(old.diagnostics[0]?.code, "DOCS_BUILD_REVISION")
  const denied = spawnSync(process.execPath, [cli, "check", "--root", root, "--no-project-code"], {
    encoding: "utf8",
  })
  assert.equal(denied.status, 1)
  assert.equal(JSON.parse(denied.stderr).diagnostics[0].code, "DOCS_PROJECT_CODE_DENIED")
  const server = createMcpServer({ root, allow: ["read"], allowProjectCode: false })
  const context = async (dimensions: Record<string, string>) => {
    const response = await server.handle({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "docs_context", arguments: { query: "orchard", context: dimensions } },
    })
    assert.ok(response && "result" in response)
    const body = response.result as {
      structuredContent: {
        status: string
        results: { markdown: string; provenance: { source: string }[] }[]
        gaps: { status: string }[]
      }
    }
    return body.structuredContent
  }
  const missing = await context({})
  assert.equal(missing.status, "no-applicable-results")
  assert.deepEqual(missing.results, [])
  assert.equal(missing.gaps[0]?.status, "unsupported-context")
  const file = "content/pages/guide/@version=v2/install.md"
  await writeFile(resolve(root, file), "# Install\n\n![Missing diagram](/gone.png)")
  const published = await context({ version: "v2" })
  assert.equal(published.results.length, 1)
  assert.match(published.results[0]!.markdown, /## Orchard[\s\S]*orchard-v2/)
  assert.doesNotMatch(published.results[0]!.markdown, /Unrelated/)
  assert.ok(published.results[0]!.provenance.some((p) => p.source === file))
  const checked = await execute(root, { operation: "contracts.check", input: { changed: true } })
  assert.equal(checked.diagnostics[0]?.code, "DOCS_LINK_BROKEN")
  assert.equal(checked.diagnostics[0]?.source, file)
  const mixed = await execute(root, {
    operation: "docs.context",
    input: { query: "orchard", from: "../" },
  })
  assert.equal(mixed.status, "invalid")
})

test("an agent can inspect a fallback and retrieve a translation from its shared URL", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/scoped-agent-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(
    resolve(root, "docs.config.ts"),
    'export default {scopes:{guides:{dimensions:{locale:{values:["en","fr"],fallback:"en"}}}}}',
  )
  for (const [id, locale] of [
    ["intro", "en"],
    ["install", "en"],
    ["install", "fr"],
  ]) {
    const folder = resolve(root, "content/pages/guides/@locale=" + locale)
    await mkdir(folder, { recursive: true })
    await writeFile(resolve(folder, id + ".md"), "# " + id + "\n\nOrchard " + locale)
  }
  await buildSite(root)
  const cli = resolve("packages/cli/dist/cli.js")
  const inspected = spawnSync(
    process.execPath,
    [
      cli,
      "context",
      "--document",
      '{"scope":"guides","id":"intro"}',
      '{"locale":"fr"}',
      "--no-project-code",
      "--root",
      root,
    ],
    { encoding: "utf8" },
  )
  assert.equal(inspected.status, 0, inspected.stderr)
  const report = JSON.parse(inspected.stdout) as {
    status: string
    resolved: { locale: string }
    requested: { locale: string }
    definitions: { id: string }[]
  }
  assert.equal(report.status, "fallback")
  assert.equal(report.resolved.locale, "en")
  assert.equal(report.requested.locale, "fr")
  assert.equal(report.definitions[0].id, "scope:guides:locale")
  const response = await execute(root, {
    operation: "docs.context",
    input: { query: "orchard", page: "/guides/locale/en/intro/?ctx.locale=fr" },
  })
  assert.equal(response.status, "ok")
  const answer = response.result as { results: { route: string }[] }
  assert.deepEqual(answer.results.map((match) => match.route).sort(), [
    "/guides/locale/en/intro/#body",
    "/guides/locale/fr/install/#body",
  ])
})

test("Context selects the passage containing a symbol and cites its actual heading", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/context-evidence-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const directory = resolve(root, "content/pages/manual")
  await mkdir(directory, { recursive: true })
  await writeFile(
    resolve(directory, "settings.md"),
    [
      "# Settings",
      "## Configure the editor",
      "Choose an editor for your project.",
      "## Delivery",
      "Set `deliveryPolicy` on this page.",
      "🍐 Background. ".repeat(150),
      "Set `retryDelayMs` to control the retry delay for a failed delivery.",
      "🍐 More details. ".repeat(150),
      "## Appendix",
      // Cross the threshold for separate heading files, including the weak editor match.
      "Background. ".repeat(3000),
    ].join("\n\n"),
  )
  await writeFile(resolve(directory, "intro.md"), "# Introduction\n\nConfigure the editor.")
  await writeFile(
    resolve(directory, "limits.md"),
    "# Limits\n\n" + "More details. ".repeat(116) + "\n\nSee `queueDepth`.\n",
  )
  await buildSite(root)
  const command = spawnSync(
    process.execPath,
    [
      resolve("packages/cli/dist/cli.js"),
      "context",
      "How do I configure retryDelayMs?",
      "--limit",
      "1",
      "--root",
      root,
      "--json",
    ],
    { encoding: "utf8" },
  )
  assert.equal(command.status, 0, command.stderr)
  const { results } = JSON.parse(command.stdout) as ContextResult
  assert.equal(results.length, 1)
  const hit = results[0]
  assert.equal(hit.route, "/manual/settings/#delivery")
  assert.equal(hit.citation.route, hit.route)
  assert.equal(hit.truncated, true)
  assert.match(hit.markdown, /retryDelayMs/)
  assert.ok(hit.markdown.length <= 1600)
  assert.equal(Buffer.from(hit.markdown).toString(), hit.markdown)
  const response = await execute(root, {
    operation: "docs.read",
    input: { citation: hit.citation },
  })
  const section = (response.result as { markdown: string }).markdown
  assert.match(section, /^## Delivery/)
  assert.ok(section.includes(hit.markdown))
  const narrow = await execute(root, {
    operation: "docs.context",
    input: { query: "How do I configure deliveryPolicy?", limit: 1 },
  })
  const [nearby] = (narrow.result as ContextResult).results
  assert.equal(nearby.route, hit.route)
  assert.match(nearby.markdown, /deliveryPolicy/)
  const tail = await execute(root, {
    operation: "docs.context",
    input: { query: "queueDepth", limit: 1 },
  })
  const [last] = (tail.result as ContextResult).results
  assert.equal(last.truncated, true)
  assert.match(last.markdown, /queueDepth/)
  const invalid = await execute(root, {
    operation: "docs.context",
    input: { query: "editor", limit: 0 },
  })
  assert.equal(invalid.status, "invalid")
})
