import assert from "node:assert/strict"
import test from "node:test"
import { execFileSync } from "node:child_process"
import { openPinnedReader } from "@docs-sdk-dev/core/reader"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { inspectMdx, markdownLinks } from "@docs-sdk-dev/core"
import { compileMarkdown } from "../packages/core/src/markdown.ts"
import { isMediaBlock, parseContentMdx, projectContent } from "@docs-sdk-dev/core/content"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "../packages/cli/src/operations.ts"
import { applyFumadocs, migrateFumadocs } from "../packages/cli/src/migrate.ts"
import { digest } from "../packages/node/src/project.ts"
import { impact } from "../packages/cli/src/impact.ts"

const audio =
  '<Audio src="/media/field.wav?day=1&amp;take=2" title="Field sounds" transcript="/media/field.txt" transcriptTitle="Read the transcript" />'
const video = '<Video src="https://media.example.com/tour.webm" title="Field tour" />'

test("MDX media projects a player and a readable link through both authoring paths", () => {
  const source = audio + "\n\n" + video
  const compiled = compileMarkdown(source, "recordings.mdx")
  assert.match(
    compiled.html,
    /<audio controls preload="none" aria-label="Field sounds" src="\/media\/field\.wav\?day=1&#x26;take=2"><\/audio>/,
  )
  assert.match(compiled.html, /<video controls.*https:\/\/media\.example\.com\/tour\.webm/)
  assert.match(compiled.markdown, /\[Read the transcript\]\(\/media\/field\.txt\)/)
  assert.match(compiled.markdown, /\[Field tour\]\(https:\/\/media\.example\.com\/tour\.webm\)/)
  assert.deepEqual(
    compiled.losses.map((loss) => [loss.kind, loss.line]),
    [
      ["media-player", 1],
      ["media-player", 3],
    ],
  )
  assert.deepEqual(compiled.links, [
    { url: "/media/field.wav?day=1&take=2", line: 1, media: true },
    { url: "/media/field.txt", line: 1 },
  ])
  const links = markdownLinks(source, { mdx: true, sourceRanges: true })
  assert.equal(
    source.slice(links[0]!.pathRange!.start, links[0]!.pathRange!.end),
    "/media/field.wav",
  )
  const rewritten = compileMarkdown(source, "recordings.mdx", undefined, 1, (_file, url) =>
    url.startsWith("/") ? "/product" + url : url,
  )
  assert.match(rewritten.html, /src="\/product\/media\/field\.wav/)
  assert.match(rewritten.html, /href="\/product\/media\/field\.txt/)
  assert.match(rewritten.markdown, /\[Field sounds\]\(\/product\/media\/field\.wav/)
  const native = parseContentMdx(source).content
  assert.deepEqual(
    native.blocks.map((block) => block.type),
    ["media", "media"],
  )
  assert.equal(projectContent(native).html, compiled.html)
  assert.match(compileMarkdown("> " + audio, "recordings.mdx").html, /<audio /)
  const nested = parseContentMdx("> " + audio)
  assert.equal(nested.losses[0]?.target, "web")
  assert.equal(nested.losses[0]?.kind, "media-player")
  assert.match(projectContent(nested.content).markdown, /\[Field sounds\]/)
  const remote = { type: "media", kind: "audio", title: "Media" }
  for (const url of [
    "//example.com/media",
    "/\\example.com/media",
    "/clip/..//example.com/media",
    "/%2fexternal",
    "javascript:alert(1)",
  ]) {
    assert.equal(isMediaBlock({ ...remote, url }), false)
  }
  for (const unsafe of [
    audio.replace("/media/field.wav", "//media.example.com/field.wav"),
    video.replace(" />", ' transcript="/notes" />'),
    video.replace('title="Field tour"', "title={title}"),
    '<Audio src="/media/field.wav" title="Field sounds">Plain text</Audio>',
  ]) {
    assert.equal(inspectMdx(unsafe)[0]?.supported, false)
    assert.throws(() => compileMarkdown(unsafe, "recordings.mdx"), {
      code: "DOCS_PROJECTION_MISSING",
    })
  }
})

test("the Site checks local player sources before publishing", async (t) => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "media-site-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    resolve(root, "content/pages/guide/recording.mdx"),
    "# Recording\n\n" + audio + "\n",
  )
  await writeFile(
    resolve(root, "docs.config.ts"),
    'export default { site: { url: "https://example.test/product/", searchCode: "include" } }',
  )
  await assert.rejects(buildSite(root), {
    code: "DOCS_LINK_BROKEN",
    location: {
      source: "content/pages/guide/recording.mdx",
      line: 3,
      document: '["guide","recording",[]]',
    },
  })
  await mkdir(resolve(root, "public/media"), { recursive: true })
  await cp("tests/fixtures/field-tone.wav", resolve(root, "public/media/field.wav"))
  await writeFile(resolve(root, "public/media/field.txt"), "Wind in the trees.")
  const build = await buildSite(root)
  assert.equal(build.documents, 1)
  const reads: string[] = []
  const reader = await openPinnedReader(build.inventoryRevision, {
    sha256: digest,
    readBytes(path) {
      reads.push(path)
      return readFile(resolve(root, "dist/site", path))
    },
  })
  const identity = { scope: "guide", id: "recording", dimensions: {} }
  const receipt = reader.documentProjections(identity)
  assert.ok(receipt)
  assert.equal(receipt.inventoryRevision, build.inventoryRevision)
  assert.deepEqual(
    receipt.targets.map((target) => target.target),
    ["web", "markdown"],
  )
  assert.equal(receipt.targets[0]?.href, "/product/guide/recording/")
  assert.deepEqual(receipt.targets[0]?.losses, [])
  assert.deepEqual(
    receipt.targets[1]?.losses.map((loss) => [loss.kind, loss.section, loss.line]),
    [["media-player", "body", 3]],
  )
  assert.deepEqual(reads, ["artifacts.json", "manifest.json"])
  for (const target of receipt.targets) {
    const bytes = await reader.readBytes(target.path)
    assert.equal(bytes.byteLength, target.bytes)
    assert.equal(digest(bytes), target.sha256)
  }
  assert.equal(reader.documentProjections({ ...identity, dimensions: { locale: "fr" } }), null)
  const request = { identity, expectedInventoryRevision: build.inventoryRevision }
  const cli = resolve("packages/cli/dist/cli.js")
  const args = (...command: string[]) => [cli, ...command, "--root", root]
  const result = execFileSync(process.execPath, args("projections", JSON.stringify(request)), {
    encoding: "utf8",
  })
  const catalog = reader.projectionCatalog()
  assert.equal(catalog.inventoryRevision, build.inventoryRevision)
  assert.deepEqual(
    catalog.catalog?.targets.map((target) => [target.target, target.relations, target.context]),
    [
      ["web", "content-links", "document-edition"],
      ["markdown", "content-links", "document-edition"],
      ["semantic", "indexed", "entity-variant"],
      ["search", "omitted", "section-edition"],
    ],
  )
  assert.equal(
    catalog.catalog?.targets.find((target) => target.target === "search")?.codeBlocks,
    "include",
  )
  assert.deepEqual(
    JSON.parse(
      execFileSync(process.execPath, args("projection-catalog", build.inventoryRevision), {
        encoding: "utf8",
      }),
    ),
    catalog,
  )
  const found = { status: "found", ...receipt }
  assert.deepEqual(JSON.parse(result), found)
  const client = new Client({ name: "projection-discovery", version: "1" })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: args("mcp", "--advanced", "--no-project-code"),
      }),
    )
    await client.listTools()
    const lookup = (expectedInventoryRevision: string) =>
      client.callTool({
        name: "docs_projections",
        arguments: { ...request, expectedInventoryRevision },
      })
    const projection = await lookup(build.inventoryRevision)
    assert.equal(projection.isError, false, JSON.stringify(projection.content))
    assert.deepEqual(projection.structuredContent, found)
    const described = await client.callTool({
      name: "docs_projection_catalog",
      arguments: { expectedInventoryRevision: build.inventoryRevision },
    })
    assert.equal(described.isError, false, JSON.stringify(described.content))
    assert.deepEqual(described.structuredContent, catalog)
    const missing = await client.callTool({
      name: "docs_projections",
      arguments: { ...request, identity: { ...identity, dimensions: { locale: "fr" } } },
    })
    assert.equal(missing.isError, false)
    assert.deepEqual(missing.structuredContent, {
      status: "not-found",
      buildRevision: build.buildRevision,
      inventoryRevision: build.inventoryRevision,
    })
    const wrong = await lookup("0".repeat(64))
    assert.equal(wrong.isError, true)
    assert.match(JSON.stringify(wrong.content), /DOCS_ARTIFACT_INTEGRITY/)
  } finally {
    await client.close()
  }
  await writeFile(resolve(root, "public/media/field.wav"), "Changed recording bytes.")
  const report = await impact(root)
  assert.ok("assetDependants" in report)
  assert.deepEqual(report.assetDependants, [
    {
      path: "public/media/field.wav",
      change: "modified",
      documents: [{ route: "/guide/recording/", sections: ["body"] }],
    },
  ])
})

test("Fumadocs migration pins the bytes of a referenced public recording", async (t) => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "media-migration-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "legacy"))
  await mkdir(resolve(root, "public/media"), { recursive: true })
  const recording = resolve(root, "public/media/field.wav")
  const body = "---\ntitle: Field recording\n---\n\n" + audio + "\n"
  await writeFile(resolve(root, "legacy/index.mdx"), body)
  await cp("tests/fixtures/field-tone.wav", recording)
  await writeFile(resolve(root, "public/media/field.txt"), "Wind in the trees.")
  const options = { source: "legacy" }
  const plan = await migrateFumadocs(root, options)
  assert.deepEqual(plan.diagnostics, [])
  await writeFile(recording, "Changed recording bytes.")
  await assert.rejects(applyFumadocs(root, { ...options, expectedPlan: plan.planRevision }), {
    code: "DOCS_PLAN_STALE",
  })
})
