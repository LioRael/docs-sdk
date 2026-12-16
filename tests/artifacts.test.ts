import { execFileSync } from "node:child_process"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"
import {
  readArtifactRange,
  sealArtifacts,
  verifyArtifacts,
  verifySite,
} from "../packages/node/src/artifacts.ts"

type DiffReply = {
  total: number
  items: unknown[]
  nextCursor?: string
  navigation: boolean
  baseline: { inventoryRevision: string }
  current: { inventoryRevision: string }
  removedRoutes: string[]
  routes: Record<string, unknown[]> & { pages: { before: string; after: string }[] }
  semantic: { documents: unknown[]; navigation: boolean }
}

test("a verified artifact range can span stream chunks while checking the rest of the file", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "docs-artifact-range-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const path = "document.md"
  const edge = 64 * 1024
  const buffer = Buffer.from("a".repeat(edge - 1) + "梨🍐" + "b".repeat(edge))
  await writeFile(join(directory, path), buffer)
  const { inventory } = await sealArtifacts(directory, "sample")
  const expected = inventory.files[path]!
  assert.deepEqual(
    await readArtifactRange(directory, path, edge - 1, 7, expected),
    Buffer.from("梨🍐"),
  )
  buffer[buffer.length - 1] = 0
  await writeFile(join(directory, path), buffer)
  await assert.rejects(readArtifactRange(directory, path, edge - 1, 7, expected), {
    code: "DOCS_ARTIFACT_INTEGRITY",
  })
})

test("verification compares pinned publications by path and bytes", async (t) => {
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
  await assert.rejects(verifyArtifacts(current, baseline.revision), {
    code: "DOCS_ARTIFACT_INTEGRITY",
  })
  await symlink(join(current, "new"), join(current, "link"))
  await assert.rejects(verifyArtifacts(current), {
    code: "DOCS_ARTIFACT_INTEGRITY",
    message: /regular artifact/,
  })
})

test("verification parses the manifest bytes it hashed even if the file changes after the read", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-artifact-manifest-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const manifest = (revision: string) =>
    JSON.stringify({ buildRevision: "sample", snapshot: { revision } })
  const path = join(root, "manifest.json")
  await writeFile(path, manifest("sealed"))
  const { revision } = await sealArtifacts(root, "sample")
  const child = `
    import fs from "node:fs"
    import files from "node:fs/promises"
    import { syncBuiltinESMExports } from "node:module"
    import { pathToFileURL } from "node:url"
    const [modulePath, root, pin, replacement] = process.argv.slice(1)
    const manifestPath = await files.realpath(root + "/manifest.json")
    const afterRead = path => {
      if (path === manifestPath) fs.writeFileSync(path, replacement)
    }
    const stream = fs.createReadStream
    const readFile = files.readFile
    fs.createReadStream = (path, ...args) => stream(path, ...args).once("end", () => afterRead(path))
    files.readFile = async (path, ...args) => {
      const bytes = await readFile(path, ...args)
      afterRead(path)
      return bytes
    }
    syncBuiltinESMExports()
    const { verifyArtifacts } = await import(pathToFileURL(modulePath).href)
    console.log(JSON.stringify((await verifyArtifacts(root, pin)).snapshot))
  `
  const result = execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      child,
      resolve("packages/node/dist/artifacts.js"),
      root,
      revision,
      manifest("later"),
    ],
    { encoding: "utf8" },
  )
  assert.deepEqual(JSON.parse(result), { revision: "sealed" })
  assert.equal(await readFile(path, "utf8"), manifest("later"))
  await assert.rejects(verifyArtifacts(root, revision), { code: "DOCS_ARTIFACT_INTEGRITY" })
})

test("a portable reader pins on open and verifies individual reads across a deployment switch", async (t) => {
  const { readFile } = await import("node:fs/promises")
  const { createHash } = await import("node:crypto")
  const { openPinnedReader, documentKey } = await import("@docs-sdk-dev/reader")
  const root = await mkdtemp(join(tmpdir(), "docs-pinned-reader-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const identity = { scope: "guide", id: "intro", dimensions: {} }
  await writeFile(
    join(root, "manifest.json"),
    JSON.stringify({
      schemaVersion: 1,
      buildRevision: "one",
      documents: [
        {
          identity,
          key: documentKey(identity),
          route: "/guide/intro/",
          title: "Intro",
          mode: "page",
          provenance: [],
          markdown: "intro.md",
          sections: [],
        },
      ],
    }),
  )
  await writeFile(join(root, "intro.md"), "first")
  await writeFile(join(root, "image"), Uint8Array.of(255, 0))
  const { revision } = await sealArtifacts(root, "one")
  const reads: string[] = []
  const host = {
    async readBytes(path: string) {
      reads.push(path)
      return readFile(join(root, path))
    },
    async sha256(bytes: Uint8Array) {
      return createHash("sha256").update(bytes).digest("hex")
    },
  }
  await assert.rejects(openPinnedReader("wrong", host), { code: "DOCS_ARTIFACT_INTEGRITY" })
  reads.length = 0
  const pinned = await openPinnedReader(revision, host)
  assert.deepEqual(reads, ["artifacts.json", "manifest.json"])
  assert.deepEqual(
    pinned.documentProjections(identity)?.targets.map((target) => target.target),
    ["markdown"],
  )
  assert.deepEqual(pinned.projectionCatalog(), {
    buildRevision: "one",
    inventoryRevision: revision,
    catalog: null,
  })
  const concurrent = await Promise.all([pinned.reader.read(identity), pinned.readText("intro.md")])
  assert.equal(concurrent[0]?.markdown, "first")
  assert.equal(concurrent[1], "first")
  assert.equal(reads.filter((path) => path === "intro.md").length, 1)
  assert.deepEqual([...(await pinned.readBytes("image"))], [255, 0])
  await writeFile(join(root, "intro.md"), "other")
  await assert.rejects(pinned.reader.read(identity), { code: "DOCS_ARTIFACT_INTEGRITY" })
  await writeFile(join(root, "intro.md"), "first")
  assert.equal(await pinned.readText("intro.md"), "first")
  assert.equal(reads.filter((path) => path === "intro.md").length, 3)
  await assert.rejects(pinned.readText("__proto__"), { code: "DOCS_ARTIFACT_INTEGRITY" })
  assert.equal(reads.includes("__proto__"), false)
})

test("publication diff ties byte and route changes to semantic consumer changes in one verified comparison", async (t) => {
  const { buildSemanticIndex, encodeSemanticShards } = await import("@docs-sdk-dev/core")
  const { digest } = await import("../packages/node/src/project.ts")
  const { diffPublications } = await import("../packages/cli/src/publication-diff.ts")
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js")
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js")
  const root = await mkdtemp(join(tmpdir(), "docs-publication-diff-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function build(directory: string, revision: string, route: string, includeIndex = true) {
    await mkdir(join(directory, "semantic"), { recursive: true })
    const { index } = buildSemanticIndex([], {
      digest,
      entities: [
        {
          id: "api:value",
          type: "api",
          data: revision,
          provenance: [{ source: "spec.json", revision }],
          externalReferences: [
            { project: "catalog", inventoryRevision: digest(revision), entity: "schema:product" },
          ],
        },
        {
          id: "document:help",
          type: "document",
          data: { title: "Help", route },
          provenance: [],
          relations: [
            { type: "references", target: "api:value", order: revision === "one" ? 0 : 1 },
          ],
        },
        { id: "document:draft", type: "document", data: { revision }, provenance: [] },
      ],
    })
    const shards = encodeSemanticShards(index, { digest })
    if (includeIndex)
      for (const { path, text } of shards.files) await writeFile(join(directory, path), text)
    await writeFile(join(directory, revision + ".txt"), revision)
    await writeFile(
      join(directory, "manifest.json"),
      JSON.stringify({
        schemaVersion: 1,
        buildRevision: revision,
        ...(includeIndex && { semantic: shards.pointer }),
        documents: [
          { key: "help", route, identity: { scope: "guide", id: "help", dimensions: {} } },
        ],
        redirects: [{ from: "/entry/", to: route }],
      }),
    )
    return (await sealArtifacts(directory, revision)).revision
  }
  const baselinePin = await build(join(root, "old"), "one", "/old/")
  const currentPin = await build(join(root, "dist/site"), "two", "/new/")
  const diff = await diffPublications(root, { against: "old", baselinePin, currentPin })
  assert.ok(diff.artifacts.modified.includes("manifest.json"))
  assert.deepEqual(diff.routes.pages, [{ key: "help", before: "/old/", after: "/new/" }])
  assert.deepEqual(diff.routes.redirects, [{ key: "/entry/", before: "/old/", after: "/new/" }])
  assert.deepEqual(
    diff.semantic.documents.find((document) => document.entity === "document:draft"),
    {
      entity: "document:draft",
      variant: "document:draft",
      context: {},
      change: "modified",
      sections: [],
      causes: [],
    },
  )
  assert.deepEqual(diff.semantic.dependants, [
    { document: "document:help", causes: ["api:value", "references:document:help->api:value"] },
  ])
  await assert.rejects(diffPublications(root, { against: "old", currentPin: baselinePin }), {
    code: "DOCS_ARTIFACT_INTEGRITY",
  })
  await build(join(root, "routes-only"), "routes-only", "/without-index/", false)

  const cli = resolve("packages/cli/dist/cli.js")
  const cliPage = (input: Record<string, unknown>) =>
    JSON.parse(
      execFileSync(process.execPath, [cli, "diff-page", JSON.stringify(input), "--root", root], {
        encoding: "utf8",
      }),
    ) as DiffReply
  const request = { against: "old", section: "artifacts", limit: 1 }
  const first = cliPage(request)
  const expectedArtifacts = (["added", "modified", "removed"] as const).flatMap((change) =>
    diff.artifacts[change].map((path) => ({ path, change })),
  )
  assert.equal(first.total, expectedArtifacts.length)
  assert.deepEqual(
    [first.baseline.inventoryRevision, first.current.inventoryRevision],
    [baselinePin, currentPin],
  )
  assert.deepEqual(cliPage({ against: "routes-only", section: "pages" }).items, [
    { key: "help", before: "/without-index/", after: "/new/" },
  ])
  const client = new Client({ name: "publication-audit", version: "1" })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [cli, "mcp", "--advanced", "--no-project-code", "--root", root],
      }),
    )
    const { tools } = await client.listTools()
    const diffTool = tools.find((tool) => tool.name === "docs_diff")
    assert.deepEqual(Object.keys(diffTool?.outputSchema?.properties ?? {}).sort(), [
      "artifacts",
      "baseline",
      "current",
      "routes",
      "semantic",
    ])
    const verifyTool = tools.find((tool) => tool.name === "docs_verify")
    assert.deepEqual(Object.keys(verifyTool?.outputSchema?.properties ?? {}).sort(), [
      "against",
      "buildRevision",
      "changes",
      "files",
      "inventoryRevision",
    ])
    const compare = await client.callTool({
      name: "docs_diff",
      arguments: { against: "old", baselinePin, currentPin },
    })
    assert.equal(compare.isError, false)
    assert.deepEqual(compare.structuredContent, JSON.parse(JSON.stringify(diff)))
    const verified = await client.callTool({
      name: "docs_verify",
      arguments: { expectedRevision: currentPin },
    })
    assert.equal(verified.isError, false)
    assert.deepEqual(
      verified.structuredContent,
      await verifySite(root, { expectedRevision: currentPin }),
    )
    const verification = await client.callTool({
      name: "docs_verify",
      arguments: { against: "old", expectedRevision: currentPin },
    })
    assert.equal(verification.isError, false)
    assert.deepEqual(verification.structuredContent, {
      ...verified.structuredContent,
      against: baselinePin,
      changes: diff.artifacts,
    })
    const page = (input: Record<string, unknown>) =>
      client.callTool({ name: "docs_diff_page", arguments: { ...request, ...input } })
    const next = await page({ cursor: first.nextCursor, limit: 100 })
    assert.equal(next.isError, false)
    const rest = next.structuredContent as { items: unknown[]; nextCursor?: string }
    assert.deepEqual([...first.items, ...rest.items], expectedArtifacts)
    assert.equal(rest.nextCursor, undefined)
    const dependants = await page({ section: "dependants", baselinePin, currentPin })
    assert.equal(dependants.isError, false)
    assert.deepEqual(dependants.structuredContent, {
      baseline: diff.baseline,
      current: diff.current,
      section: "dependants",
      items: diff.semantic.dependants,
      total: 1,
      navigation: true,
    })
    for (const [section, items] of Object.entries({
      pages: diff.routes.pages,
      redirects: diff.routes.redirects,
      documents: diff.semantic.documents,
      entities: Object.entries(diff.semantic.entities).flatMap(([type, rows]) =>
        rows.map((row) => ({ type, ...row })),
      ),
      relations: diff.semantic.relations,
      evidence: diff.semantic.evidence,
      externalReferences: diff.semantic.externalReferences ?? [],
    })) {
      const response = await page({ section, limit: 100 })
      assert.equal(response.isError, false, section)
      assert.deepEqual((response.structuredContent as { items: unknown[] }).items, items, section)
    }
    for (const input of [{ section: "pages" }, { against: "routes-only" }]) {
      const stale = await page({ cursor: first.nextCursor, ...input })
      assert.equal(stale.isError, true)
      assert.match(JSON.stringify(stale.content), /DOCS_DIFF_CURSOR/)
    }
    const tooLarge = await page({ limit: 101 })
    assert.equal(tooLarge.isError, true)
    assert.match(JSON.stringify(tooLarge.content), /DOCS_OPERATION_INPUT/)
    await rm(join(root, "dist/site"), { recursive: true })
    await build(join(root, "dist/site"), "three", "/next/")
    const stale = await page({ cursor: first.nextCursor })
    assert.equal(stale.isError, true)
    assert.match(JSON.stringify(stale.content), /DOCS_DIFF_CURSOR/)
  } finally {
    await client.close()
  }
})

test("a verified publication diff reports a pure page reorder in whole and paged reads", async (t) => {
  const { buildSite } = await import("../packages/cli/src/operations.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-publication-navigation-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pages = join(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await writeFile(join(pages, "alpha.md"), "# Alpha\n\nThe first page.")
  await writeFile(join(pages, "beta.md"), "# Beta\n\nThe second page.")
  await writeFile(join(pages, "_meta.json"), '{"pages":["alpha","beta"]}')
  await buildSite(root)
  const baseline = await realpath(join(root, "dist/site"))
  const baselinePin = (await verifyArtifacts(baseline)).revision
  await writeFile(join(pages, "_meta.json"), '{"pages":["beta","alpha"]}')
  await buildSite(root)
  const current = await realpath(join(root, "dist/site"))
  const currentPin = (await verifyArtifacts(current)).revision
  assert.notEqual(currentPin, baselinePin)
  const cli = (...args: string[]) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [resolve("packages/cli/dist/cli.js"), ...args, "--root", root, "--no-project-code"],
        { encoding: "utf8" },
      ),
    ) as DiffReply
  const result = cli("diff", baseline, "--baseline-pin", baselinePin, "--current-pin", currentPin)
  assert.deepEqual(result.routes.pages, [])
  assert.deepEqual(result.semantic.documents, [])
  assert.equal(result.semantic.navigation, true)
  const page = cli(
    "diff-page",
    JSON.stringify({ against: baseline, baselinePin, currentPin, section: "documents" }),
  )
  assert.deepEqual(page.items, [])
  assert.equal(page.total, 0)
  assert.equal(page.navigation, true)
})

test("publication reports compare the public routes of differently mounted builds", async (t) => {
  const { buildSite } = await import("../packages/cli/src/operations.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-publication-mount-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  const pages = join(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await writeFile(join(pages, "start.md"), "# Start\n\n## Details\n\nLearn more.")
  const config = join(root, "docs.config.ts")
  const external = "https://legacy.example/manual?edition=1#start"
  const configure = (mount: string) =>
    writeFile(
      config,
      `
    export const collections = () => ({})
    export const site = { url: "https://docs.example.test/${mount}" }
    export const redirects = [{ from: "/legacy/", to: "/guide/start/?edition=1#details" }, { from: "/external/", to: ${JSON.stringify(external)} }]

export default { collections: Object.values(collections()), site, redirects }
`,
    )
  await configure("original")
  await buildSite(root)
  const baseline = await realpath(join(root, "dist/site"))
  const baselinePin = (await verifyArtifacts(baseline)).revision
  await configure("latest")
  const cli = (...args: string[]) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [resolve("packages/cli/dist/cli.js"), ...args, "--root", root],
        { encoding: "utf8" },
      ),
    ) as DiffReply
  const impact = cli("impact", "--against", baseline, "--baseline-pin", baselinePin)
  assert.deepEqual(impact.removedRoutes, [
    "/original/external/",
    "/original/guide/",
    "/original/guide/start/",
    "/original/legacy/",
  ])

  await buildSite(root)
  const currentPin = (await verifyArtifacts(join(root, "dist/site"))).revision
  const diff = cli("diff", baseline, "--baseline-pin", baselinePin, "--current-pin", currentPin)
  assert.deepEqual(
    diff.routes.pages.map(({ before, after }: { before: string; after: string }) => [
      before,
      after,
    ]),
    [["/original/guide/start/", "/latest/guide/start/"]],
  )
  assert.deepEqual(diff.routes.redirects, [
    { key: "/latest/external/", before: null, after: external },
    { key: "/latest/guide/", before: null, after: "/latest/guide/start/" },
    { key: "/latest/legacy/", before: null, after: "/latest/guide/start/?edition=1#details" },
    { key: "/original/external/", before: external, after: null },
    { key: "/original/guide/", before: "/original/guide/start/", after: null },
    { key: "/original/legacy/", before: "/original/guide/start/?edition=1#details", after: null },
  ])
  for (const section of ["pages", "redirects"]) {
    const page = cli(
      "diff-page",
      JSON.stringify({ against: baseline, baselinePin, currentPin, section }),
    )
    assert.deepEqual(page.items, diff.routes[section])
  }
})

test("a portal resolves colliding external IDs only from the selected project, receipt and context", async (t) => {
  const { readFile } = await import("node:fs/promises")
  const { buildSemanticIndex, encodeSemanticShards } = await import("@docs-sdk-dev/core")
  const { createReferenceReader } = await import("@docs-sdk-dev/reader")
  const { digest } = await import("../packages/node/src/project.ts")
  const { renderApiReference, renderReferenceSources } =
    await import("../examples/react/src/references.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-portal-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  type EntityInput = import("@docs-sdk-dev/core").EntityInput
  async function publish(
    project: string,
    endpoint: string,
    externalReferences: import("@docs-sdk-dev/reader").ExternalReference[] = [],
    variant: Partial<Pick<EntityInput, "data" | "context" | "provenance">> = {},
  ) {
    const dir = join(root, endpoint)
    await mkdir(join(dir, "semantic"), { recursive: true })
    const { index } = buildSemanticIndex([], {
      digest,
      entities: [
        {
          id: "api:status",
          type: "api",
          externalReferences,
          context: { locale: "en" },
          data: { method: "GET", path: "/" + endpoint },
          provenance: [{ source: "spec.json" }],
          ...variant,
        },
      ],
    })
    const shards = encodeSemanticShards(index, { digest })
    for (const file of shards.files) await writeFile(join(dir, file.path), file.text)
    await writeFile(
      join(dir, "manifest.json"),
      JSON.stringify({
        schemaVersion: 1,
        buildRevision: endpoint,
        documents: [],
        semantic: shards.pointer,
      }),
    )
    const reads: string[] = []
    return {
      project,
      inventoryRevision: (await sealArtifacts(dir, endpoint)).revision,
      reads,
      host: {
        sha256: digest,
        async readBytes(path: string) {
          reads.push(path)
          return readFile(join(dir, path))
        },
      },
    }
  }
  const a = await publish("accounts", "accounts"),
    next = await publish("accounts", "accounts-v2"),
    b = await publish("billing", "billing")
  const reader = createReferenceReader([a, next, b])
  const ref = {
    project: a.project,
    inventoryRevision: a.inventoryRevision,
    entity: "api:status",
    context: { locale: "en" },
  }
  assert.equal((await reader.resolve({ ...ref, project: b.project })).status, "unknown-publication")
  assert.equal((await reader.resolve({ ...ref, project: "missing" })).status, "unknown-project")
  assert.deepEqual([...a.reads, ...next.reads, ...b.reads], [])
  const [one, two] = await Promise.all([
    renderApiReference(reader, ref),
    renderApiReference(reader, ref),
  ])
  assert.equal(one, two)
  assert.match(one, /GET \/accounts</)
  assert.equal(a.reads.length, 3)
  assert.match(
    await renderApiReference(reader, { ...ref, inventoryRevision: next.inventoryRevision }),
    /GET \/accounts-v2</,
  )
  assert.match(
    await renderApiReference(reader, {
      ...ref,
      project: b.project,
      inventoryRevision: b.inventoryRevision,
    }),
    /GET \/billing</,
  )
  assert.equal(
    (await reader.resolve({ ...ref, context: { locale: "fr" } })).status,
    "unsupported-context",
  )
  const docs = await publish("manual", "manual", [
    ref,
    { ...ref, project: b.project, inventoryRevision: b.inventoryRevision },
  ])
  const outer = await publish("portal", "portal", [
    { ...ref, project: docs.project, inventoryRevision: docs.inventoryRevision },
  ])
  const portal = createReferenceReader([docs, a, b, outer, next])
  const rootRef = { ...ref, project: docs.project, inventoryRevision: docs.inventoryRevision }
  const sources = await renderReferenceSources(portal, rootRef)
  assert.match(sources, /accounts · api:status · spec.json/)
  assert.match(sources, /billing · api:status · spec.json/)
  const steps = await portal.trace(rootRef, 3)
  assert.equal(steps[0]?.reference.project, "manual")
  assert.deepEqual(
    steps
      .slice(1)
      .map((step) => step.reference.project)
      .sort(),
    ["accounts", "billing"],
  )
  assert.ok(steps.slice(1).every((step) => step.from === 0 && step.result.status === "exact"))
  const portalRoot = { ...ref, project: outer.project, inventoryRevision: outer.inventoryRevision }
  const newEdition = { ...ref, inventoryRevision: next.inventoryRevision }
  const report = await portal.consumers({ ...ref, context: { locale: "en", platform: "web" } }, [
    portalRoot,
    newEdition,
  ])
  assert.ok(report.status === "exact")
  assert.deepEqual(
    report.consumers.map((match) => match.path.map((item) => item.project)),
    [["portal", "manual", "accounts"]],
  )
  assert.deepEqual(report.unchecked, [])
  const data = { method: "GET", path: "/accounts" }
  const revisedEvidence = await publish("accounts", "accounts-evidence", [], {
    data,
    provenance: [{ source: "spec.json", range: { start: 2, end: 4 } }],
  })
  const unchanged = await publish("accounts", "accounts-no-change", [], { data })
  const edition = await publish("accounts", "accounts-web", [], {
    data,
    context: { locale: "en", platform: "web" },
  })
  const references = await publish(
    "accounts",
    "accounts-references",
    [{ ...ref, project: b.project, inventoryRevision: b.inventoryRevision }],
    { data },
  )
  const unavailable = await publish("accounts", "accounts-fr", [], {
    data,
    context: { locale: "fr" },
  })
  const reviewer = createReferenceReader([
    docs,
    a,
    b,
    outer,
    next,
    revisedEvidence,
    unchanged,
    edition,
    references,
    unavailable,
  ])
  const requested = { ...ref, context: { locale: "en", platform: "web" } }
  for (const [candidate, changed] of [
    [next, "facts"],
    [revisedEvidence, "provenance"],
    [unchanged, null],
    [edition, "variant"],
    [references, "externalReferences"],
  ] as const) {
    const review = await reviewer.review(requested, candidate.inventoryRevision, [
      portalRoot,
      newEdition,
    ])
    assert.equal(review.status, "exact")
    assert.deepEqual(
      Object.entries(review.changes)
        .filter(([, value]) => value)
        .map(([name]) => name),
      changed ? [changed] : [],
    )
    assert.deepEqual(review.consumers, report.consumers)
    assert.deepEqual(review.unchecked, [])
  }
  for (const [candidate, status] of [
    [unavailable, "unsupported-context"],
    [b, "unknown-publication"],
  ] as const) {
    const review = await reviewer.review(requested, candidate.inventoryRevision, [portalRoot])
    assert.equal(review.status, "candidate-unavailable")
    assert.equal(review.after.status, status)
    assert.deepEqual(review.consumers, report.consumers)
  }
  const unknown = await reviewer.review(
    { ...requested, project: "missing" },
    next.inventoryRevision,
    [portalRoot],
  )
  assert.equal(unknown.status, "baseline-unavailable")
  assert.equal(unknown.before.status, "unknown-project")
  assert.equal(await renderApiReference(reviewer, ref), one)
  const partial = await createReferenceReader([outer, a]).consumers(ref, [portalRoot])
  assert.ok(partial.status === "exact")
  assert.deepEqual(partial.consumers, [])
  assert.deepEqual(
    partial.unchecked.map((item) => [item.reference.project, item.reason]),
    [["manual", "unknown-project"]],
  )
  const partialReview = await createReferenceReader([outer, a, next]).review(
    ref,
    next.inventoryRevision,
    [portalRoot],
  )
  assert.equal(partialReview.status, "exact")
  assert.deepEqual(partialReview.unchecked, partial.unchecked)
  assert.equal(
    (await createReferenceReader([docs]).trace(rootRef))[1]?.result.status,
    "unknown-project",
  )
  await assert.rejects(portal.trace(rootRef, 2), { code: "DOCS_TRACE_LIMIT" })
  assert.throws(() => createReferenceReader([a, a]), { code: "DOCS_REFERENCE_INVALID" })
  await writeFile(join(root, "accounts", a.reads[2]!), "damaged")
  await assert.rejects(createReferenceReader([a]).resolve(ref), { code: "DOCS_ARTIFACT_INTEGRITY" })
})

test("mixed delivery resolves aliases, renders verified Markdown on demand and delegates unowned paths", async (t) => {
  const { readFile } = await import("node:fs/promises")
  const { openPinnedReader, documentKey } = await import("@docs-sdk-dev/reader")
  const { digest } = await import("../packages/node/src/project.ts")
  const { createPortalHandler } = await import("../examples/react/src/delivery.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-mixed-delivery-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const documents = []
  for (const scope of ["help", "guide"]) {
    const identity = { scope, id: "welcome", dimensions: { locale: "en" } }
    const route = "/" + scope + "/welcome/"
    await mkdir(join(root, scope, "welcome"), { recursive: true })
    await writeFile(join(root, route, "index.html"), "Static " + scope)
    await writeFile(join(root, scope + ".md"), "# Hello\n\nFrom **" + scope + "**.\n")
    documents.push({
      identity,
      key: documentKey(identity),
      title: "Welcome",
      route,
      markdown: scope + ".md",
      sections: [],
    })
  }
  const translated = { scope: "help", id: "welcome", dimensions: { locale: "fr" } }
  await writeFile(join(root, "french.md"), "# Bienvenue")
  documents.push({
    identity: translated,
    key: documentKey(translated),
    title: "Bienvenue",
    route: "/help/fr/welcome/",
    markdown: "french.md",
    sections: [],
  })
  await writeFile(
    join(root, "manifest.json"),
    JSON.stringify({
      schemaVersion: 1,
      buildRevision: "one",
      documents,
      redirects: [
        { from: "/old/", to: "/help/welcome/#hello" },
        { from: "/external/", to: "https://legacy.example/manual?edition=1#start" },
      ],
    }),
  )
  const { revision } = await sealArtifacts(root, "one")
  const reads: string[] = []
  const publication = await openPinnedReader(revision, {
    sha256: digest,
    readBytes(path) {
      reads.push(path)
      return readFile(join(root, path))
    },
  })
  const handle = createPortalHandler(publication, {
    renderOnRequest: (scope) => scope === "help",
    serveAsset: async () => new Response("host asset"),
  })
  const request = (path: string, method = "GET") =>
    handle(new Request("https://portal.example" + path, { method }))
  assert.equal(
    (await request("/old?q=1")).headers.get("location"),
    "https://portal.example/help/welcome/?q=1#hello",
  )
  assert.equal((await request("/help/welcome")).status, 301)
  assert.equal(
    (await request("/help/welcome/", "HEAD")).headers.get("Cache-Control"),
    "private, no-store",
  )
  assert.deepEqual(reads, ["artifacts.json", "manifest.json"])
  const dynamic = await request("/help/welcome/")
  assert.match(await dynamic.text(), /<strong>help<\/strong>/)
  assert.equal(await (await request("/guide/welcome/")).text(), "Static guide")
  assert.equal(await (await request("/theme.css")).text(), "host asset")
  assert.equal((await request("/guide/welcome/", "POST")).status, 405)
  assert.deepEqual(reads.slice(2), ["help.md", "guide/welcome/index.html"])
  const { createPortalServer } = await import("../examples/react/src/node-server.ts")
  const server = createPortalServer("https://portal.example", publication, {
    renderOnRequest: () => true,
    serveAsset: async () => new Response(null, { status: 404 }),
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  try {
    const address = server.address()
    assert.ok(address && typeof address === "object")
    const response = await fetch("http://127.0.0.1:" + address.port + "/help/welcome/")
    assert.equal(response.status, 200)
    assert.match(await response.text(), /<strong>help<\/strong>/)
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    )
  }
  const mountedRoot = await mkdtemp(join(tmpdir(), "docs-mounted-portal-"))
  t.after(() => rm(mountedRoot, { recursive: true, force: true }))
  const { cp } = await import("node:fs/promises")
  await cp(root, mountedRoot, {
    recursive: true,
    filter: (path) => path !== join(root, "artifacts.json"),
  })
  const manifest = JSON.parse(await readFile(join(mountedRoot, "manifest.json"), "utf8")) as Record<
    string,
    unknown
  >
  await writeFile(
    join(mountedRoot, "manifest.json"),
    JSON.stringify({ ...manifest, basePath: "/products/docs" }),
  )
  const mounted = await sealArtifacts(mountedRoot, "one")
  const mountedPublication = await openPinnedReader(mounted.revision, {
    sha256: digest,
    readBytes: (path) => readFile(join(mountedRoot, path)),
  })
  const mountedPortal = createPortalHandler(mountedPublication, {
    renderOnRequest: (scope) => scope === "help",
    serveAsset: async () => new Response("host asset"),
  })
  const fetchMounted = (path: string) => mountedPortal(new Request("https://portal.example" + path))
  assert.equal(
    (await fetchMounted("/products/docs/old?q=1")).headers.get("location"),
    "https://portal.example/products/docs/help/welcome/?q=1#hello",
  )
  assert.equal(
    (await fetchMounted("/products/docs/external?q=1")).headers.get("location"),
    "https://legacy.example/manual?edition=1#start",
  )
  const dynamicHtml = await (await fetchMounted("/products/docs/help/welcome/?from=search")).text()
  assert.match(dynamicHtml, /<strong>help<\/strong>/)
  assert.ok(
    dynamicHtml.includes(
      '<link rel="canonical" href="https://portal.example/products/docs/help/welcome/"/>',
    ),
  )
  assert.ok(
    dynamicHtml.includes(
      '<link rel="alternate" hrefLang="fr" href="https://portal.example/products/docs/help/fr/welcome/"/>',
    ),
  )
  const french = await (await fetchMounted("/products/docs/help/fr/welcome/")).text()
  assert.ok(
    french.includes(
      '<link rel="alternate" hrefLang="en" href="https://portal.example/products/docs/help/welcome/"/>',
    ),
  )
  assert.equal(await (await fetchMounted("/products/docs/guide/welcome/")).text(), "Static guide")
  assert.equal(await (await fetchMounted("/help/welcome/")).text(), "host asset")
  await writeFile(join(root, "help.md"), "unreviewed")
  await assert.rejects(request("/help/welcome/"), { code: "DOCS_ARTIFACT_INTEGRITY" })
})

test("a verified delivery catalog rejects missing declared files and targets", async (t) => {
  const { createHash } = await import("node:crypto")
  const { openPinnedReader } = await import("@docs-sdk-dev/reader")
  const root = await mkdtemp(join(tmpdir(), "docs-delivery-catalog-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const host = {
    readBytes: (path: string) => readFile(join(root, path)),
    sha256: (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex"),
  }
  for (const delivery of [
    { files: ["delivery/titles/absent"] },
    { files: [], requires: ["web"] },
  ]) {
    await writeFile(
      join(root, "manifest.json"),
      JSON.stringify({
        buildRevision: "one",
        schemaVersion: 1,
        documents: [],
        projections: {
          schemaVersion: 1,
          targets: [],
          deliveries: [{ id: "titles", version: "1", ...delivery }],
        },
      }),
    )
    const { revision } = await sealArtifacts(root, "one")
    await assert.rejects(openPinnedReader(revision, host), { code: "DOCS_ARTIFACT_INTEGRITY" })
    await rm(join(root, "artifacts.json"))
  }
})
