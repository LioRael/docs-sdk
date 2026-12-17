import { copyPlayground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { apply, inspect, plan, readPlanContent } from "../packages/cli/src/templates.ts"
import { capture, digest, loadProject, project } from "../packages/node/src/project.ts"
import { publish } from "../packages/cli/src/web.ts"
import { impact } from "../packages/cli/src/impact.ts"
import { check } from "../packages/cli/src/check.ts"
import { buildSite, execute } from "../packages/cli/src/operations.ts"
import { createMcpServer } from "../packages/cli/src/mcp.ts"

type ToolResponse<T> = {
  result: {
    isError: boolean
    content: { type: string; text: string }[]
    structuredContent: T
  }
}

test("a validated source snapshot pins CLI and MCP builds and impact reports", async (t) => {
  const { execFileSync, spawnSync } = await import("node:child_process")
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js")
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js")
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk", "validated-build-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    resolve(root, "docs.inputs.json"),
    JSON.stringify({ schemaVersion: 1, include: [], environment: ["DOCS_TEST_SITE_TITLE"] }),
  )
  const config = resolve(root, "docs.config.ts")
  const configuration =
    "export default ({ environment }) => ({ site: { title: environment.DOCS_TEST_SITE_TITLE } })"
  await writeFile(config, configuration)
  const source = resolve(root, "content/pages/guide/start.md")
  const topic = resolve(root, "content/pages/guide/topic.md")
  await writeFile(source, "# Start\n\nOriginal content.")
  await writeFile(topic, "# Topic\n\nOriginal topic.")
  const cli = resolve("packages/cli/dist/cli.js")
  const env = { ...process.env, DOCS_TEST_SITE_TITLE: "Reviewed site" }
  const args = (...command: string[]) => [cli, ...command, "--root", root]
  const run = <T>(...command: string[]) =>
    JSON.parse(execFileSync(process.execPath, args(...command), { env, encoding: "utf8" })) as T
  type Impact = {
    current: string
    baseline: { snapshot: string; inventoryRevision: string }
    documents: { route: string }[]
    changes?: unknown[]
    relations?: unknown[]
    evidence?: unknown[]
    externalReferences?: unknown[]
    removedRoutes?: unknown[]
  }
  type ImpactPage = {
    current: string
    mode?: string
    baseline: Impact["baseline"]
    total: number
    items: unknown[]
    reportRevision: string
    nextCursor?: string
  }
  const validated = run<{ valid: boolean; snapshotRevision: string }>("validate")
  assert.equal(validated.valid, true)
  assert.match(validated.snapshotRevision, /^[0-9a-f]{64}$/)
  const expectedSnapshot = validated.snapshotRevision as string
  assert.deepEqual(run("validate", "--expected-snapshot", expectedSnapshot), validated)
  const built = run<{ snapshotRevision: string; buildRevision: string; inventoryRevision: string }>(
    "build",
    "--expected-snapshot",
    expectedSnapshot,
  )
  assert.equal(built.snapshotRevision, expectedSnapshot)
  const file = resolve(root, "dist/site/manifest.json")
  const published = await readFile(file, "utf8")
  assert.equal(JSON.parse(published).snapshot.revision, expectedSnapshot)
  assert.equal(
    run<Impact>("impact", "--files", "--expected-snapshot", expectedSnapshot).current,
    expectedSnapshot,
  )

  const changedEnv = spawnSync(
    process.execPath,
    args("build", "--expected-snapshot", expectedSnapshot),
    {
      env: { ...env, DOCS_TEST_SITE_TITLE: "Unreviewed title" },
      encoding: "utf8",
    },
  )
  assert.equal(changedEnv.status, 1)
  assert.match(changedEnv.stderr, /DOCS_PLAN_STALE/)
  assert.equal(await readFile(file, "utf8"), published)
  await writeFile(source, "# Start\n\nEdited content.")
  await writeFile(topic, "# Topic\n\nEdited topic.")

  const currentSnapshot = run<{ snapshotRevision: string }>("validate").snapshotRevision
  const against = "dist/revisions/" + built.buildRevision
  const impactFlags = [
    "impact",
    "--against",
    against,
    "--baseline-pin",
    built.inventoryRevision,
    "--expected-snapshot",
    currentSnapshot,
  ]
  const compared = run<Impact>(...impactFlags)
  assert.equal(compared.current, currentSnapshot)
  assert.equal(compared.baseline.snapshot, expectedSnapshot)
  assert.equal(compared.baseline.inventoryRevision, built.inventoryRevision)
  assert.deepEqual(
    compared.documents.map((item: { route: string }) => item.route),
    ["/guide/start/", "/guide/topic/"],
  )
  const impactArgs = {
    against,
    baselinePin: built.inventoryRevision,
    expectedSnapshot: currentSnapshot,
  }
  const firstPage = run<ImpactPage>(
    "impact-page",
    JSON.stringify({ ...impactArgs, section: "documents", limit: 1 }),
  )
  assert.equal(firstPage.current, currentSnapshot)
  assert.deepEqual(firstPage.baseline, compared.baseline)
  assert.equal(firstPage.total, 2)
  assert.deepEqual(firstPage.items, compared.documents.slice(0, 1))
  const fileMode = run<ImpactPage>(
    "impact-page",
    JSON.stringify({ mode: "files", section: "documents", expectedSnapshot: currentSnapshot }),
  )
  assert.equal(fileMode.mode, "files")
  assert.deepEqual(fileMode.items, run<Impact>("impact", "--files").documents)
  const rendered = execFileSync(process.execPath, args(...impactFlags, "--format", "markdown"), {
    env,
    encoding: "utf8",
  })
  assert.ok(rendered.includes(currentSnapshot))
  assert.ok(rendered.includes(built.inventoryRevision))
  const staleFiles = spawnSync(
    process.execPath,
    args("impact", "--files", "--expected-snapshot", expectedSnapshot),
    { env, encoding: "utf8" },
  )
  assert.equal(staleFiles.status, 1)
  assert.match(staleFiles.stderr, /DOCS_PLAN_STALE/)

  const client = new Client({ name: "snapshot-build-review", version: "1" })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: args("mcp", "--advanced", "--allow", "read,write"),
        env: { DOCS_TEST_SITE_TITLE: env.DOCS_TEST_SITE_TITLE },
      }),
    )
    await client.listTools()
    const nextPage = { ...impactArgs, section: "documents", limit: 1, cursor: firstPage.nextCursor }
    const page = (options: Record<string, unknown>) =>
      client.callTool({ name: "docs_impact_page", arguments: options })
    const lastPage = await page(nextPage)
    assert.equal(lastPage.isError, false, JSON.stringify(lastPage.content))
    const last = lastPage.structuredContent as {
      items: unknown[]
      reportRevision: string
      nextCursor?: string
    }
    assert.deepEqual(last.items, compared.documents.slice(1))
    assert.equal(last.reportRevision, firstPage.reportRevision)
    assert.equal(last.nextCursor, undefined)
    const wrongSection = await page({ ...nextPage, section: "changes" })
    assert.equal(wrongSection.isError, true)
    assert.match(JSON.stringify(wrongSection.content), /DOCS_IMPACT_CURSOR/)
    for (const section of [
      "changes",
      "relations",
      "evidence",
      "externalReferences",
      "removedRoutes",
    ] as const) {
      const response = await page({ ...impactArgs, section })
      assert.equal(response.isError, false, JSON.stringify(response.content))
      const result = response.structuredContent as { items: unknown[]; reportRevision: string }
      assert.equal(result.reportRevision, firstPage.reportRevision)
      assert.deepEqual(result.items, compared[section] ?? [])
    }

    const impactResult = await client.callTool({ name: "docs_impact", arguments: impactArgs })
    assert.equal(impactResult.isError, false, JSON.stringify(impactResult.content))
    assert.deepEqual(impactResult.structuredContent, compared)
    for (const name of ["docs_validate", "docs_build", "docs_impact"]) {
      const rejected = await client.callTool({ name, arguments: { expectedSnapshot } })
      assert.equal(rejected.isError, true)
      assert.match(JSON.stringify(rejected.content), /DOCS_PLAN_STALE/)
    }
    assert.equal(await readFile(file, "utf8"), published)
    await writeFile(config, 'throw new Error("Unreviewed configuration was loaded.")')
    const unchecked = await client.callTool({ name: "docs_build", arguments: { expectedSnapshot } })
    assert.equal(unchecked.isError, true)
    assert.match(JSON.stringify(unchecked.content), /DOCS_PLAN_STALE/)
    const staleImpact = await client.callTool({ name: "docs_impact", arguments: impactArgs })
    assert.equal(staleImpact.isError, true)
    assert.match(JSON.stringify(staleImpact.content), /DOCS_PLAN_STALE/)
    const stalePage = await page(nextPage)
    assert.equal(stalePage.isError, true)
    assert.match(JSON.stringify(stalePage.content), /DOCS_PLAN_STALE/)
    await writeFile(config, configuration)
    const fresh = await client.callTool({ name: "docs_validate", arguments: {} })
    assert.equal(fresh.isError, false)
    const { snapshotRevision } = fresh.structuredContent as { snapshotRevision: string }
    assert.notEqual(snapshotRevision, expectedSnapshot)
    const rebuilt = await client.callTool({
      name: "docs_build",
      arguments: { expectedSnapshot: snapshotRevision },
    })
    assert.equal(rebuilt.isError, false, JSON.stringify(rebuilt.content))
    const receipt = rebuilt.structuredContent as {
      snapshotRevision: string
      inventoryRevision: string
      buildRevision: string
    }
    assert.equal(receipt.snapshotRevision, snapshotRevision)
    const wrongBaseline = await page({
      ...nextPage,
      against: "dist/revisions/" + receipt.buildRevision,
      baselinePin: receipt.inventoryRevision,
    })
    assert.equal(wrongBaseline.isError, true)
    assert.match(JSON.stringify(wrongBaseline.content), /DOCS_IMPACT_CURSOR/)
    const manifest = JSON.parse(await readFile(file, "utf8")) as {
      snapshot: { revision: string }
      documents: { route: string; markdown: string }[]
    }
    assert.equal(manifest.snapshot.revision, snapshotRevision)
    assert.match(
      await readFile(
        resolve(
          root,
          "dist/site",
          manifest.documents.find((item: { route: string }) => item.route === "/guide/start/")!
            .markdown,
        ),
        "utf8",
      ),
      /Edited content\./,
    )
    assert.equal(
      run<{ inventoryRevision: string }>("verify", "--revision", receipt.inventoryRevision)
        .inventoryRevision,
      receipt.inventoryRevision,
    )
  } finally {
    await client.close()
  }
})

test("shared edit validates all outputs, rejects stale plans, writes once and republishes coherent artifacts", async () => {
  const source = process.cwd()
  await mkdir(resolve(source, ".docs-sdk"), { recursive: true })
  const fixture = await mkdtemp(resolve(source, ".docs-sdk/workflow-"))
  try {
    await copyPlayground(fixture)
    await symlink(resolve(source, "node_modules"), resolve(fixture, "node_modules"), "dir")
    const details = await inspect(fixture, "components")
    const file = resolve(fixture, details.editable!.file)
    const original = await readFile(file, "utf8")
    const request = {
      schemaVersion: 1 as const,
      binding: "components",
      expectedSnapshot: details.snapshot,
      operation: { type: "section.move" as const, section: "props", before: "examples" },
    }
    const rejected = await plan(fixture, {
      ...request,
      operation: { ...request.operation, section: "missing" },
    })
    assert.equal(rejected.status, "invalid")
    const proposed = await plan(fixture, request)
    assert.equal(proposed.status, "ready", JSON.stringify(proposed))
    if (!("planId" in proposed) || !proposed.planId) throw new Error("Expected a saved plan")
    assert.equal(proposed.impact!.considered, 4)
    assert.equal(proposed.impact!.changed, 2)
    assert.equal(proposed.impact!.unchangedByReason["whole-page-replacement"], 1)
    assert.equal(proposed.impact!.unchangedByReason["entry-order-override"], 1)
    assert.equal(await readFile(file, "utf8"), original)
    const confirmed = await readPlanContent(fixture, {
      planId: proposed.planId,
      target: "configuration",
      side: "after",
    })
    assert.equal(confirmed.revision, proposed.write.afterRevision)
    const document = proposed.impact.preview.find((row) => row.changed)!
    const projected = await readPlanContent(fixture, {
      planId: proposed.planId,
      target: "markdown",
      side: "after",
      key: document.key,
      maxBytes: 65536,
    })
    assert.equal(projected.nextCursor, undefined)
    const member = resolve(fixture, "content/_notes/new-member.md")
    await writeFile(member, "Added after planning.")
    await assert.rejects(apply(fixture, proposed.planId), {
      code: "DOCS_PLAN_STALE",
      location: { source: "content/_notes/new-member.md" },
    })
    await rm(member)
    const calls = await Promise.allSettled([
      apply(fixture, proposed.planId),
      apply(fixture, proposed.planId),
    ])
    assert.equal(
      calls.filter((call) => call.status === "fulfilled" && call.value.status === "applied").length,
      1,
    )
    assert.equal((await apply(fixture, proposed.planId)).status, "already_current")
    assert.equal(await readFile(file, "utf8"), confirmed.text)
    assert.deepEqual(JSON.parse(confirmed.text).sections, JSON.parse(original).sections)
    const snapshot = await capture(fixture)
    await buildSite(fixture)
    const output = resolve(fixture, "dist/site")
    const manifest = JSON.parse(
      await readFile(resolve(output, "manifest.json"), "utf8"),
    ) as import("@docs-sdk-dev/reader").Manifest
    const artifact = resolve(
      output,
      manifest.documents.find((doc) => doc.key === document.key)!.markdown,
    )
    assert.equal(await readFile(artifact, "utf8"), projected.text)
    for (const doc of manifest.documents) {
      const html = await readFile(resolve(output, "." + doc.route, "index.html"), "utf8")
      const markdown = await readFile(resolve(output, doc.markdown), "utf8")
      assert.ok(html.includes(manifest.buildRevision))
      const webIds = [...html.matchAll(/<section id="([^"]+)"/g)].map((match) => match[1])
      assert.deepEqual(
        webIds,
        doc.sections.map((section) => section.id),
      )
      const headings = [...markdown.matchAll(/^## (.*)$/gm)].map((match) => match[1])
      if (doc.mode === "template")
        assert.deepEqual(
          headings,
          doc.sections.flatMap((section) => section.title ?? []),
        )
      if (doc.mode === "replacement") assert.doesNotMatch(html, /data-docs-example/)
    }
    const { createSemanticLoader } = await import("@docs-sdk-dev/reader")
    const semantic = createSemanticLoader(manifest.semantic!, (file) =>
      readFile(resolve(output, file), "utf8"),
    )
    for (const doc of manifest.documents) {
      const entity = await semantic.resolve(
        `document:${doc.identity.scope}/${doc.identity.id}`,
        doc.identity.dimensions,
      )
      assert.equal(entity.status, "exact", doc.key)
      assert.deepEqual(
        (
          await semantic.relations(`document:${doc.identity.scope}/${doc.identity.id}`, {
            type: "contains",
            context: doc.identity.dimensions,
          })
        ).map((relation) => relation.target.split("#")[1]),
        doc.sections.map((section) => section.id),
        "contains follows the published order",
      )
    }
    const trace = await semantic.trace("section:components/disclosure#props", {
      version: "v1",
      locale: "fr",
    })
    assert.equal(trace.status, "exact")
    if (trace.status === "exact")
      assert.ok(
        trace.value.some(
          (step) =>
            step.type === "prop" &&
            step.provenance.some((item) => item.source === "site/disclosure.tsx" && item.range),
        ),
      )
    const full = await semantic.loadAll()
    assert.equal(full.entities.length, manifest.semantic!.entities)
    assert.equal(full.relations.length, manifest.semantic!.relations)

    const manifestBytes = await readFile(resolve(output, "manifest.json"), "utf8")
    const rebuilt = await buildSite(fixture)
    assert.equal(
      rebuilt.buildRevision,
      manifest.buildRevision,
      "unchanged inputs reproduce the build revision",
    )
    assert.equal(await readFile(resolve(fixture, "dist/site/manifest.json"), "utf8"), manifestBytes)
    assert.equal(manifest.snapshot!.revision, snapshot.revision)

    assert.deepEqual((await impact(fixture)).recommendation, "none")
    const component = resolve(fixture, "site/disclosure.tsx")
    await writeFile(
      component,
      (await readFile(component, "utf8")).replace(
        "defaultOpen?: boolean",
        "defaultOpen?: boolean\n  /** Called when the disclosure opens or closes. */\n  onToggle?: (open: boolean) => void",
      ),
    )
    const report = await impact(fixture)
    assert.deepEqual(
      [report.mode, report.coverage, report.recommendation],
      ["semantic", "complete", "rebuild-all"],
      "the component also feeds the bundled example",
    )
    assert.deepEqual(
      report.changes.map((change) => [change.path, change.attribution]),
      [["site/disclosure.tsx", "projection"]],
    )
    assert.ok(report.mode === "semantic")
    assert.deepEqual(
      report.documents.map((document) => [
        document.route,
        document.sections.map((section) => section.id),
      ]),
      [
        ["/components/version/v1/locale/en/disclosure/", ["props"]],
        ["/components/version/v1/locale/fr/disclosure/", ["props"]],
      ],
      "only the props sections show the new prop",
    )
    assert.deepEqual(
      report.mode === "semantic" &&
        report.entities.prop!.map((entity) => [entity.variant, entity.change]),
      [["prop:components/disclosure#onToggle@version=v1", "added"]],
    )
    // A CI job compares a branch with the base branch's published build; no local file map is needed.
    await cp(resolve(fixture, "dist/site/"), resolve(fixture, "base"), {
      recursive: true,
      dereference: true,
    })
    const againstBase = await impact(fixture, { against: "base" })
    assert.ok(againstBase.mode === "semantic")
    assert.deepEqual(
      againstBase.documents.map((document) => document.variant),
      report.documents.map((document) => document.variant),
    )
    assert.deepEqual(
      againstBase.changes.map((change) => change.path),
      ["site/disclosure.tsx"],
    )
    assert.ok("unchecked" in againstBase && !againstBase.unchecked!.includes("site/style.css"))
    await assert.rejects(impact(fixture, { against: "base", mode: "files" }), {
      code: "DOCS_OPERATION_INPUT",
    })
    const baseDirectory = resolve(fixture, "base")
    const baselinePin = digest(await readFile(resolve(baseDirectory, "artifacts.json")))
    const pinnedImpact = await execute(
      fixture,
      { operation: "docs.impact", input: { against: "base", baselinePin } },
      ["read"],
    )
    assert.equal(pinnedImpact.status, "ok")
    assert.deepEqual(pinnedImpact.result, {
      ...againstBase,
      baseline: { ...againstBase.baseline, inventoryRevision: baselinePin },
    })
    await assert.rejects(impact(fixture, { against: "base", baselinePin: "0".repeat(64) }), {
      code: "DOCS_ARTIFACT_INTEGRITY",
    })
    const sourceIndex = resolve(baseDirectory, manifest.dependencies!.path)
    await writeFile(sourceIndex, (await readFile(sourceIndex, "utf8")) + " ")
    const tampered = await execute(
      fixture,
      { operation: "docs.impact", input: { against: "base", baselinePin } },
      ["read"],
    )
    assert.equal(tampered.status, "error")
    assert.equal(tampered.diagnostics[0]?.code, "DOCS_ARTIFACT_INTEGRITY")
    assert.equal(tampered.diagnostics[0]?.source, manifest.dependencies!.path)
    await rm(resolve(fixture, "base"), { recursive: true })
    const byFile = await impact(fixture, { mode: "files" })
    assert.ok(
      byFile.mode === "files" && byFile.shardsRead <= 3,
      `file impact read ${byFile.shardsRead} shards`,
    )
    assert.ok(
      byFile.documents[0]!.sections.length > 1,
      "file attribution marks every section built from the file",
    )

    const changed = await check(fixture, { changed: true })
    // The added prop changes the component relation and the file revision of the other Disclosure facts.
    assert.deepEqual(
      [changed.scope.mode, changed.status, changed.checked],
      ["changed", "pass", 12],
      "checks include changed facts, relation endpoints, updated evidence and both Disclosure editions",
    )
    await writeFile(
      component,
      (await readFile(component, "utf8")).replace(
        "  /** Called when the disclosure opens or closes. */\n",
        "",
      ),
    )
    const failing = await check(fixture, { changed: true })
    assert.equal(failing.status, "fail")
    assert.deepEqual(
      failing.findings.map((finding) => [
        finding.contract,
        finding.severity,
        finding.entity,
        finding.evidence[0]!.range!.start,
      ]),
      [["prop-has-description", "error", "prop:components/disclosure#onToggle@version=v1", 10]],
    )
    const broken = await capture(fixture)
    const definition = await loadProject(fixture, broken)
    await assert.rejects(
      publish(fixture, broken, await project(broken, definition).compile(), {
        contracts: definition.contracts,
      }),
      { code: "DOCS_CONTRACT_FAILED" },
    )
    // Editing English prose reaches the French edition through its derivation, not through a file it reads.
    const projectFile = resolve(fixture, "content/reference-collections.ts")
    await writeFile(
      projectFile,
      (await readFile(projectFile, "utf8")).replace('summary: "Reveal', 'summary: "Edited. Reveal'),
    )
    const stale = await check(fixture, { changed: true })
    assert.ok(
      stale.findings.some(
        (finding) =>
          finding.contract === "derivation-current" &&
          finding.entity === "document:components/disclosure@locale=fr,version=v1",
      ),
      JSON.stringify(stale.findings),
    )

    const found = await execute(
      fixture,
      {
        operation: "docs.search",
        input: {
          query: "propriétés de la divulgation",
          context: { version: "v1", locale: "fr" },
          limit: 3,
        },
      },
      ["read"],
    )
    const results = (
      found.result as { results: { section: string; context: Record<string, string> }[] }
    ).results
    assert.equal(found.status, "ok")
    assert.ok(
      results.some(
        (result) => result.section === "section:components/disclosure#props@locale=fr,version=v1",
      ),
    )
    assert.ok(
      results.every(
        (result) => result.context.locale === undefined || result.context.locale === "fr",
      ),
      "no English edition",
    )
    const tooMany = await execute(
      fixture,
      { operation: "docs.search", input: { query: "x", limit: 50 } },
      ["read"],
    )
    assert.equal(tooMany.diagnostics[0]!.code, "DOCS_OPERATION_INPUT")
    const evaluated = await execute(fixture, { operation: "docs.eval" }, ["read"])
    assert.deepEqual(
      [evaluated.status, (evaluated.result as { status: string }).status],
      ["ok", "pass"],
      JSON.stringify(evaluated.result),
    )
    const readOnly = await execute(
      fixture,
      {
        operation: "semantic.entity",
        input: { id: "component:components/disclosure", context: { version: "v1" } },
      },
      ["read"],
    )
    assert.deepEqual(
      [readOnly.status, (readOnly.result as { status: string }).status],
      ["ok", "found"],
    )
    const blocked = await execute(
      fixture,
      { operation: "template.apply", input: { planId: proposed.planId } },
      ["read"],
    )
    assert.equal(blocked.status, "denied")
    const log = (await readFile(resolve(fixture, ".docs-sdk/audit.jsonl"), "utf8"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { operation: string; status: string })
    assert.deepEqual(
      log.map((record) => [record.operation, record.status]),
      [["template.apply", "denied"]],
      "only the state-changing request is recorded; direct function calls bypass the operation layer",
    )

    const agent = createMcpServer({ advanced: true, root: fixture, allow: ["read"] })
    await agent.handle({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18" },
    })
    const called = (await agent.handle({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "semantic_trace",
        arguments: {
          id: "section:components/disclosure#props",
          context: { version: "v1", locale: "en" },
        },
      },
    })) as ToolResponse<{
      value: {
        type: string
        entity: string
        data: { type: string; required: boolean }
        provenance: { source: string; range: { start: number } }[]
      }[]
    }>
    assert.equal(called.result.isError, false)
    assert.ok(
      called.result.structuredContent.value.some(
        (step: { type: string; provenance: { source: string }[] }) =>
          step.type === "symbol" && step.provenance[0]!.source === "site/disclosure.tsx",
      ),
    )
    const title = called.result.structuredContent.value.find(
      (step: { entity: string }) => step.entity === "prop:components/disclosure#title",
    )!
    assert.deepEqual(
      [title.data.type, title.data.required, title.provenance[0].range.start],
      ["string", true, 5],
      "a trace answers both the facts and where they come from",
    )
  } finally {
    await rm(fixture, { recursive: true, force: true })
  }
})

test("a saved plan pages every collection sharing its editable config", async () => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/shared-plan-"))
  try {
    await mkdir(resolve(root, "content"))
    await writeFile(resolve(root, "package.json"), '{"type":"module"}')
    await cp("bun.lock", resolve(root, "bun.lock"))
    await writeFile(resolve(root, "content/order.json"), "{}")
    await writeFile(
      resolve(root, "docs.config.ts"),
      `import { inlineSource } from "@docs-sdk-dev/core/sources";

      import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
      const template = defineTemplate({ id: "shared", source: "docs.config.ts",
        sections: ["a", "b"].map(id => ({ id, build: () => ({ markdown: id === "a" ? "[共用🙂](/guide/page-0/)" : id }) })) })
      export const site = { url: "https://example.test/docs" }
      const collections = () => Object.fromEntries(["help", "guide", "conditional"].map(id => [id,
        defineCollection({ id, scope: id, template, ...(id === "guide" && { templateOperations: [] }), ...(id !== "conditional" && { templateConfig: "content/order.json" }),
          from: inlineSource(async ({read}) => id === "conditional" ? [{ id: JSON.parse((await read("content/order.json")).text).order ? "new" : "old", title: "Topic", data: {} }] : Array.from({ length: 15 }, (_, i) => ({ id: "page-" + i, title: "Page " + i, data: {} }))) })]))

export default { site, collections: Object.values(collections()) }
`,
    )
    await writeFile(
      resolve(root, "docs.inputs.json"),
      JSON.stringify({
        schemaVersion: 1,
        include: [],
        environment: ["DOCS_TEST_PLAN_ENVIRONMENT"],
      }),
    )
    const captured = await capture(root)
    const { execFileSync } = await import("node:child_process")
    const cli = resolve("packages/cli/dist/cli.js")
    const run = <T>(...command: string[]) =>
      JSON.parse(
        execFileSync(process.execPath, [cli, ...command, "--root", root], { encoding: "utf8" }),
      ) as T
    type Inspection = {
      snapshot: string
      consumers: unknown[]
      editable: { operations: unknown[] }
    }
    const inspected = run<Inspection>(
      "template",
      "inspect",
      "help",
      "--expected-snapshot",
      captured.revision,
    )
    assert.deepEqual(run<Inspection>("template", "inspect", "guide").editable.operations, [])
    const denied = await plan(root, {
      schemaVersion: 1,
      binding: "guide",
      expectedSnapshot: captured.revision,
      operation: { type: "section.move", section: "b", before: "a" },
    })
    assert.equal(denied.status, "invalid")
    assert.equal(denied.diagnostics?.[0]?.code, "DOCS_TEMPLATE_OPERATION_DENIED")
    assert.equal(await readFile(resolve(root, "content/order.json"), "utf8"), "{}")
    const selection = { binding: "help", expectedSnapshot: captured.revision, limit: 1 }
    type ConsumerPage = {
      snapshot: string
      total: number
      consumers: unknown[]
      reportRevision: string
      nextCursor?: string
    }
    const consumers = run<ConsumerPage>("inspect-page", JSON.stringify(selection))
    assert.equal(consumers.snapshot, captured.revision)
    assert.equal(consumers.total, 15)
    assert.deepEqual(consumers.consumers, inspected.consumers.slice(0, 1))
    const reviewer = createMcpServer({ advanced: true, root, allow: ["read"] })
    await reviewer.handle({
      jsonrpc: "2.0",
      id: 20,
      method: "initialize",
      params: { protocolVersion: "2025-06-18" },
    })
    const nextConsumers = async (binding = "help") => {
      const response = (await reviewer.handle({
        jsonrpc: "2.0",
        id: 21,
        method: "tools/call",
        params: {
          name: "template_inspect_page",
          arguments: { ...selection, binding, cursor: consumers.nextCursor, limit: 100 },
        },
      })) as ToolResponse<ConsumerPage>
      return response.result
    }
    const lastConsumers = await nextConsumers()
    assert.equal(lastConsumers.isError, false, JSON.stringify(lastConsumers.content))
    assert.deepEqual(lastConsumers.structuredContent.consumers, inspected.consumers.slice(1))
    assert.equal(lastConsumers.structuredContent.reportRevision, consumers.reportRevision)
    assert.equal(lastConsumers.structuredContent.nextCursor, undefined)
    const wrongBinding = await nextConsumers("guide")
    assert.equal(wrongBinding.isError, true)
    assert.match(JSON.stringify(wrongBinding.content), /DOCS_TEMPLATE_CURSOR/)
    const proposed = await plan(root, {
      schemaVersion: 1,
      binding: "help",
      expectedSnapshot: inspected.snapshot,
      operation: { type: "section.move", section: "b", before: "a" },
    })
    assert.ok(proposed.status === "ready" && proposed.planId, JSON.stringify(proposed))
    assert.equal(proposed.impact.changed, 32)
    assert.equal(proposed.impact.omittedFromPreview, 7)
    const { preview } = await import("../packages/cli/src/templates.ts")
    const first = await preview(root, proposed.planId)
    assert.deepEqual(first.rows, proposed.impact.preview)
    assert.equal(first.nextOffset, 25)
    const writer = createMcpServer({ advanced: true, root, allow: ["read", "write"] })
    await writer.handle({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18" },
    })
    const stale = async () => {
      const reply = (await writer.handle({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "template_apply",
          arguments: { planId: proposed.planId },
        },
      })) as ToolResponse<unknown>
      assert.equal(reply.result.isError, true)
      const [diagnostic] = (
        JSON.parse(reply.result.content[0].text) as {
          diagnostics: { code: string; field?: string; source?: string }[]
        }
      ).diagnostics
      assert.equal(diagnostic.code, "DOCS_PLAN_STALE")
      return diagnostic
    }
    const previous = process.env.DOCS_TEST_PLAN_ENVIRONMENT
    try {
      process.env.DOCS_TEST_PLAN_ENVIRONMENT = (previous ?? "") + "private-test-input"
      const diagnostic = await stale()
      assert.equal(diagnostic.field, "environment")
      assert.doesNotMatch(JSON.stringify(diagnostic), /private-test-input/)
    } finally {
      if (previous === undefined) delete process.env.DOCS_TEST_PLAN_ENVIRONMENT
      else process.env.DOCS_TEST_PLAN_ENVIRONMENT = previous
    }
    await rm(resolve(root, "package.json"))
    assert.equal((await stale()).source, "package.json")
    await writeFile(resolve(root, "package.json"), '{"type":"module"}')
    await writeFile(resolve(root, "content/order.json"), '{"order":["b","a"]}')
    const staleConsumers = await nextConsumers()
    assert.equal(staleConsumers.isError, true)
    assert.match(JSON.stringify(staleConsumers.content), /DOCS_PLAN_STALE/)
    const { planInputs } = await import("../packages/cli/src/templates.ts")
    const agent = createMcpServer({
      advanced: true,
      root,
      allow: ["read"],
      allowProjectCode: false,
    })
    await agent.handle({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18" },
    })
    const document = first.rows.find((row) => row.route === "/guide/page-0/")!
    const selector = {
      planId: proposed.planId,
      target: "markdown",
      side: "after",
      key: document.key,
      maxBytes: 7,
    }
    type PlanBytes = { text: string; revision: string; bytes: number; nextCursor?: string }
    const firstBytes = JSON.parse(
      execFileSync(process.execPath, [cli, "plan-read", JSON.stringify(selector), "--root", root], {
        encoding: "utf8",
      }),
    ) as PlanBytes
    const read = async (input: Record<string, unknown>) => {
      const response = (await agent.handle({
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "template_read", arguments: input },
      })) as ToolResponse<PlanBytes>
      return response.result
    }
    const otherSide = await read({ ...selector, side: "before", cursor: firstBytes.nextCursor })
    assert.equal(otherSide.isError, true)
    assert.match(JSON.stringify(otherSide.content), /DOCS_PLAN_CURSOR/)
    let markdown = firstBytes.text
    let cursor = firstBytes.nextCursor
    while (cursor) {
      const result = await read({ ...selector, cursor })
      assert.equal(result.isError, false, JSON.stringify(result.content))
      const chunk = result.structuredContent
      assert.equal(chunk.revision, firstBytes.revision)
      assert.ok(Buffer.byteLength(chunk.text) <= selector.maxBytes)
      markdown += chunk.text
      cursor = chunk.nextCursor
    }
    assert.equal(Buffer.byteLength(markdown), firstBytes.bytes)
    assert.equal(digest(markdown), firstBytes.revision)
    assert.match(markdown, /b\n\n\[共用🙂\]\(\/docs\/guide\/page-0\/\)/u)
    const before = await read({ planId: proposed.planId, target: "configuration", side: "before" })
    assert.equal(before.isError, false)
    assert.equal(before.structuredContent.text, "{}")
    assert.equal(before.structuredContent.revision, proposed.write.beforeRevision)
    const rows: { path: string; revision: string }[] = []
    let offset: number | null = 0
    do {
      const response = (await agent.handle({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "template_inputs",
          arguments: { planId: proposed.planId, offset, limit: 2 },
        },
      })) as ToolResponse<{
        snapshot: string
        environmentRevision: string
        total: number
        rows: { path: string; revision: string }[]
        nextOffset: number | null
      }>
      assert.equal(response.result.isError, false)
      const page = response.result.structuredContent
      assert.equal(page.snapshot, captured.revision)
      assert.equal(page.environmentRevision, captured.environment!.revision)
      assert.equal(page.total, captured.files.size)
      assert.ok(page.rows.length <= 2)
      rows.push(...page.rows)
      offset = page.nextOffset
    } while (offset !== null)
    assert.deepEqual(
      rows,
      Array.from(captured.files, ([path, file]) => ({ path, revision: file.revision })),
    )
    const reviewedPage = (await agent.handle({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "template_preview",
        arguments: { planId: proposed.planId, offset: first.nextOffset },
      },
    })) as ToolResponse<unknown>
    assert.equal(reviewedPage.result.isError, false)
    const last = await preview(root, proposed.planId, first.nextOffset!)
    assert.deepEqual(reviewedPage.result.structuredContent, last)
    assert.equal(last.rows.length, 7)
    assert.equal(last.nextOffset, null)
    assert.equal(new Set([...first.rows, ...last.rows].map((row) => row.key)).size, 32)
    assert.deepEqual(
      last.rows
        .filter((row) => row.identity.scope === "conditional")
        .map((row) => row.reason)
        .sort(),
      ["document-added", "document-removed"],
    )
    assert.deepEqual((await preview(root, proposed.planId, 33)).rows, [])
    await assert.rejects(preview(root, proposed.planId, 0, 101), { code: "DOCS_OPERATION_INPUT" })
    const saved = resolve(root, ".docs-sdk/plans", proposed.planId + ".json")
    const legacy = JSON.parse(await readFile(saved, "utf8")) as Record<string, unknown>
    delete legacy.inputs
    delete legacy.environmentRevision
    delete legacy.original
    delete legacy.markdown
    const oldBytes = JSON.stringify(legacy)
    const oldId = digest(oldBytes)
    await writeFile(resolve(root, ".docs-sdk/plans", oldId + ".json"), oldBytes)
    await assert.rejects(planInputs(root, oldId), { code: "DOCS_PLAN_INCOMPLETE" })
    await assert.rejects(
      readPlanContent(root, { planId: oldId, target: "configuration", side: "before" }),
      { code: "DOCS_PLAN_INCOMPLETE" },
    )
    assert.equal(
      (await readPlanContent(root, { planId: oldId, target: "configuration", side: "after" }))
        .revision,
      proposed.write.afterRevision,
    )
    assert.deepEqual((await preview(root, oldId)).rows, first.rows)
    await writeFile(saved, (await readFile(saved, "utf8")) + " ")
    await assert.rejects(preview(root, proposed.planId), { code: "DOCS_PLAN_UNKNOWN" })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("inspect locates the patch that omitted a section and describes how to restore it", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/omit-inspect-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content"))
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { inlineSource } from "@docs-sdk-dev/core/sources";
export default { collections: [{
    id: "guide", scope: "guide", templateConfig: "content/shared.json",
    template: { id: "notes", source: "docs.config.ts", sections: [
      { id: "notes", build: () => ({ markdown: "Restored notes" }) }
    ] }, from: inlineSource(() => [{ id: "example", title: "Example", data: {} }])
  }] }`,
  )
  const config = resolve(root, "content/shared.json")
  await writeFile(config, JSON.stringify({ sections: { notes: { omit: true } } }))
  const omitted = (await inspect(root, "guide")).consumers[0]!.omitted[0]!
  assert.equal(omitted.reason, "omit")
  assert.deepEqual(omitted.provenance, [{ source: "content/shared.json", layer: "collection" }])
  assert.deepEqual(omitted.restore, { field: "sections.notes.omit", value: false })
  await writeFile(config, JSON.stringify({ sections: { notes: { omit: omitted.restore.value } } }))
  assert.deepEqual(
    (await inspect(root, "guide")).consumers[0]!.sections.map((section) => section.id),
    ["notes"],
  )
})

test("template inspection and candidate validation report the project's actual delivery targets", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/portable-plan-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await cp("bun.lock", resolve(root, "bun.lock"))
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  await writeFile(resolve(root, "order.json"), "{}")
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { inlineSource } from "@docs-sdk-dev/core/sources";

    export default {
      publication: {targets:[{ id:"outline", version:"1", requires:["search"],
        async deliver(manifest) {
          const ids = manifest.documents[0].sections.map(section => section.id)
          return {"order.txt":ids.join("\\n"), [ids[0]+".txt"]:ids[0]}
        }}]},
      collections:[{id:"guide",scope:"guide",templateConfig:"order.json",
        from: inlineSource(() => [{id:"page",title:"Page",data:{}}]),
        template:{id:"guide",source:"docs.config.ts",
          sections:["a","b"].map(id => ({id,build:() => ({markdown:id})}))}}]
    }
  `,
  )
  const { execFileSync } = await import("node:child_process")
  const cli = <T>(...args: string[]) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [resolve("packages/cli/dist/cli.js"), ...args, "--root", root, "--json"],
        { encoding: "utf8" },
      ),
    ) as T
  const descriptor = cli<{ snapshot: string; template: { targets: string[] } }>(
    "template",
    "inspect",
    "guide",
  )
  const expected = ["markdown", "manifest", "semantic", "search", "delivery/outline"]
  assert.deepEqual(descriptor.template.targets, expected)
  const candidate = cli<{
    status: string
    planId: string
    validation: { requiredTargets: string[] }
    diff: { artifacts: number }
  }>(
    "plan",
    JSON.stringify({
      schemaVersion: 1,
      binding: "guide",
      expectedSnapshot: descriptor.snapshot,
      artifactDiff: true,
      operation: { type: "section.move", section: "b", before: "a" },
    }),
  )
  assert.equal(candidate.status, "ready")
  assert.deepEqual(candidate.validation.requiredTargets, expected)
  assert.equal(await readFile(resolve(root, "order.json"), "utf8"), "{}")
  const rows: {
    path: string
    change: string
    before?: { sha256: string; bytes: number }
    after?: { sha256: string; bytes: number }
  }[] = []
  type ArtifactPage = { total: number; rows: typeof rows; nextOffset: number | null }
  let nextOffset: number | null = 0
  do {
    const page: ArtifactPage = cli<ArtifactPage>(
      "plan-artifacts",
      candidate.planId,
      String(nextOffset),
      "2",
      "--no-project-code",
    )
    assert.equal(page.total, candidate.diff.artifacts)
    rows.push(...page.rows)
    nextOffset = page.nextOffset
  } while (nextOffset !== null)
  assert.equal(rows.length, candidate.diff.artifacts)
  const delivery = (path: string) => rows.find((row) => row.path === "delivery/outline/" + path)
  assert.deepEqual(delivery("order.txt"), {
    path: "delivery/outline/order.txt",
    change: "modified",
    before: { bytes: 3, sha256: digest("a\nb") },
    after: { bytes: 3, sha256: digest("b\na") },
  })
  assert.equal(delivery("a.txt")?.change, "removed")
  assert.equal(delivery("b.txt")?.change, "added")
  assert.equal(
    rows.some((row) => row.path.includes("index.html")),
    false,
  )
  cli("apply", candidate.planId)
  cli("build")
  assert.equal(
    await readFile(resolve(root, "dist/site/delivery/outline/order.txt"), "utf8"),
    "b\na",
  )
  await assert.rejects(readFile(resolve(root, "dist/site/guide/page/index.html")), {
    code: "ENOENT",
  })
})

test("a plan predicts the exact applied publication when config and Web import the editable binding", async (t) => {
  const { execFileSync } = await import("node:child_process")
  const { diffArtifacts } = await import("@docs-sdk-dev/reader")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/exact-plan-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const path of [
    "site",
    "public",
    "content/pages/manual",
    "helpers/node_modules/format-order",
  ])
    await mkdir(resolve(root, path), { recursive: true })
  await cp("bun.lock", resolve(root, "bun.lock"))
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  await writeFile(resolve(root, "public/order.json"), '{"order":["a","b"]}')
  await writeFile(
    resolve(root, "helpers/node_modules/format-order/package.json"),
    '{"type":"module","exports":"./index.js"}',
  )
  await writeFile(
    resolve(root, "helpers/node_modules/format-order/index.js"),
    'export const format = order => order.join("-")',
  )
  await writeFile(resolve(root, "helpers/format.ts"), 'export {format} from "format-order"')
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { inlineSource } from "@docs-sdk-dev/core/sources";

    import binding from "./public/order.json" with { type: "json" }
    import {format} from "./helpers/format.ts"
    export default { collections: [{ id: "guide", scope: "guide", templateConfig: "public/order.json",
      from: inlineSource(() => [{ id: "page", title: format(binding.order), data: {} }]),
      template: { id: "guide", source: "docs.config.ts", sections: ["a","b"].map(id => ({
        id, build: () => ({markdown:id})
      })) }
    }] }
  `,
  )
  await writeFile(
    resolve(root, "content/pages/manual/start.mdx"),
    "# Start\n\n<Callout>\n\nRead this.\n\n</Callout>\n",
  )
  await writeFile(
    resolve(root, "site/theme.tsx"),
    `
    import binding from "../public/order.json"
    export default {renderers:{callout: p => <aside data-section-order={binding.order.join("-")}>{p.renderDefault()}</aside>}}
  `,
  )
  const cli = <T>(...args: string[]) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [resolve("packages/cli/dist/cli.js"), ...args, "--root", root, "--json"],
        { encoding: "utf8" },
      ),
    ) as T
  const output = (path: string) => readFile(resolve(root, "dist/site", path), "utf8")
  const capturePublication = async (order: string) => {
    cli("build")
    const manifest = JSON.parse(await output("manifest.json")) as {
      documents: { route: string; title: string }[]
    }
    assert.equal(
      manifest.documents.find((doc: { route: string }) => doc.route === "/guide/page/")!.title,
      order,
    )
    assert.ok(
      (await output("manual/start/index.html")).includes('data-section-order="' + order + '"'),
    )
    return JSON.parse(
      await output("artifacts.json"),
    ) as import("@docs-sdk-dev/reader").ArtifactInventory
  }
  const original = await capturePublication("a-b")
  const snapshot = cli<{ snapshot: string }>("template", "inspect", "guide").snapshot
  const candidate = cli<{ status: string; planId: string }>(
    "plan",
    JSON.stringify({
      schemaVersion: 1,
      binding: "guide",
      expectedSnapshot: snapshot,
      artifactDiff: true,
      operation: { type: "section.move", section: "b", before: "a" },
    }),
  )
  assert.equal(candidate.status, "ready", JSON.stringify(candidate))
  const preview = cli<{ nextOffset: number | null; rows: unknown[] }>(
    "plan-artifacts",
    candidate.planId,
    "0",
    "100",
    "--no-project-code",
  )
  assert.equal(preview.nextOffset, null)
  assert.equal(cli<{ snapshot: string }>("template", "inspect", "guide").snapshot, snapshot)
  cli("apply", candidate.planId)
  const applied = await capturePublication("b-a")
  const changes = diffArtifacts(original, applied)
  const expected = (["added", "modified", "removed"] as const).flatMap((change) =>
    changes[change].map((path) => ({
      path,
      change,
      ...(original.files[path] && { before: original.files[path] }),
      ...(applied.files[path] && { after: applied.files[path] }),
    })),
  )
  assert.ok(changes.modified.includes("manual/start/index.html"))
  assert.ok(changes.modified.includes("manifest.json"))
  assert.ok(changes.modified.includes("order.json"))
  assert.deepEqual(preview.rows, expected)
})
