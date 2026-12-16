import assert from "node:assert/strict"
import test from "node:test"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import {
  buildSemanticIndex,
  createCompiler,
  canonicalJson,
  contextKey,
  encodeSemanticShards,
  type EntityInput,
} from "@docs-sdk-dev/core"
import {
  affectedViews,
  composeView,
  detachFragment,
  isContentTree,
  parseContentMarkdown,
  parseContentMdx,
  projectContent,
  type AnnotationProjection,
  type InlineAnnotation,
  type LiteralBlock,
} from "@docs-sdk-dev/core/content"
import { parseContentJson, upgradeContentJsonDocument } from "@docs-sdk-dev/core/content-json"
import { createSemanticReader, decodeSemanticShard, type Manifest } from "@docs-sdk-dev/reader"
import { helpExample } from "../examples/content/src/help.ts"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const fragment = (id: string, blocks: unknown[], context = {}): EntityInput => ({
  id,
  type: "fragment",
  data: { schemaVersion: 1, blocks },
  context,
  provenance: [{ source: "shared.json" }],
})
const view = { id: "guide", document: "fragment:a", context: { locale: "zh", version: "v1" } }
const reader = (...entities: EntityInput[]) =>
  createSemanticReader(buildSemanticIndex([], { entities, digest }).index)

test("the authored MDX guide keeps source evidence and both projections through native JSON", async () => {
  const file = "content/pages/guide/authoring.mdx"
  const source = await readFile(new URL("../apps/playground/" + file, import.meta.url), "utf8")
  // Exercise line endings and UTF-16 positions in frontmatter without changing the guide on disk.
  const page = source.replace("Write guides", "📝 Write guides").replace(/\r?\n/g, "\r\n")
  const parsed = parseContentMdx(page, { file, page: true })
  assert.equal(parsed.source, page)
  assert.equal(parsed.content.blocks[0]?.type, "heading")
  const start = page.indexOf("<Callout>\r\n")
  const end = page.indexOf("</Callout>", start) + "</Callout>".length
  assert.ok(start > 0)
  assert.ok(parsed.ranges.some((range) => range.start === start && range.end === end))
  const line = page.slice(0, start).split("\n").length
  assert.ok(
    parsed.losses.some(
      (loss) => "source" in loss && loss.source === file && "line" in loss && loss.line === line,
    ),
  )
  const upgraded = upgradeContentJsonDocument(JSON.stringify(parsed.content), "authoring.json")
  const restored = parseContentJson(upgraded.source, "authoring.json")
  assert.equal(restored.sourceVersion, 2)
  assert.equal(
    new Set(restored.content.blocks.map((block) => block.blockId)).size,
    parsed.content.blocks.length,
  )
  const projected = projectContent(
    composeView(view, reader(fragment(view.document, restored.content.blocks))).content,
  )
  assert.deepEqual(projected, projectContent(parsed.content))
  assert.deepEqual(projected.losses, parsed.losses)
  assert.match(projected.markdown, /^# Authoring\b/)
  assert.match(projected.markdown, /\[Getting started\]\(\.\/getting-started\.md\)/)
  assert.match(projected.markdown, /Open the generated Markdown file in a text editor\./)
  assert.match(projected.html, /Keep section IDs stable/)
  assert.match(projected.html, /Open the published route in a browser\./)
  assert.match(projected.html, /Added offline walking directions\./)
})

test("source ranges address original bytes decoded as UTF-16; GFM task lists and typed inline content survive projection", () => {
  const source =
    "📚\r\n===\r\n\r\nUse **a** and `b`.\r\n\r\n- [x] done\r\n\r\n<div>hidden</div>\r\n"
  const parsed = parseContentMarkdown(source)
  assert.equal(parsed.source, source)
  assert.deepEqual(
    parsed.content.blocks.map((block) => block.type),
    ["heading", "paragraph", "list", "markdown"],
  )
  assert.equal(source.slice(parsed.ranges[2]!.start, parsed.ranges[2]!.end), "- [x] done")
  assert.ok(isContentTree(JSON.parse(JSON.stringify(parsed.content))))
  assert.equal(
    isContentTree({ schemaVersion: 1, blocks: [{ type: "heading", depth: 9, children: [] }] }),
    false,
  )
  const output = projectContent(parsed.content)
  assert.match(output.html, /<strong>a<\/strong>/)
  assert.match(output.markdown, /- \[x\] done/)
  assert.equal(output.losses[0]?.kind, "raw-html")
})

test("four host placements track only their own authentication fragment edition", async () => {
  const { views, outputs, affected, textOnly } = await helpExample()
  assert.match(textOnly.markdown, /Use the sign-in endpoint/)
  assert.deepEqual(
    textOnly.losses.map((loss) => loss.kind),
    ["custom-block", "custom-block"],
  )
  assert.deepEqual(affected, ["guide/zh", "help-panel/zh", "api-reference/zh", "blog/zh"])
  assert.match(outputs[0]!.markdown, /POST \/session/)
  assert.match(outputs[3]!.html, /令牌/)
  assert.equal(views[0]!.view.document, views[3]!.view.document)
  const api = views[0]!.dependencies.find((dep) => dep.entity === "api:sessions/signIn")
  assert.ok(api?.provenance[0]?.range?.start)
})

test("composition reports broken, cyclic, ambiguous, unregistered and stale pinned reads", () => {
  const link = (target: string) => ({ type: "include", target })
  const a = fragment("fragment:a", [link("fragment:b")])
  const b = fragment("fragment:b", [])
  assert.throws(() => composeView(view, reader(a)), /not-found/)
  assert.throws(
    () => composeView(view, reader(a, { ...b, context: { locale: "fr" } })),
    /unsupported-context/,
  )
  assert.throws(
    () => composeView(view, reader(a, fragment(b.id, [link(a.id)]))),
    /fragment:a -> fragment:b -> fragment:a/,
  )
  assert.throws(
    () =>
      composeView(
        view,
        reader(a, { ...b, context: { locale: "zh" } }, { ...b, context: { version: "v1" } }),
      ),
    /ambiguous/,
  )
  const pin = reader(b).entity(b.id)!.variants[0]!.factRevision
  const pinned = fragment(a.id, [{ ...link(b.id), factRevision: pin }])
  const initial = composeView(view, reader(pinned, b))
  assert.deepEqual(
    affectedViews([initial], reader(pinned, b, { ...b, context: { locale: "zh" } })),
    ["guide"],
  )
  assert.throws(
    () =>
      composeView(view, reader(pinned, fragment(b.id, [{ type: "markdown", value: "changed" }]))),
    /Stale fact pin/,
  )
  assert.throws(
    () =>
      composeView(view, reader(fragment(a.id, [{ type: "custom", name: "missing", attrs: null }]))),
    /Missing projection/,
  )
})

test("independent facts merge evidence deterministically, survive shards and reject conflicting relations", () => {
  const a = fragment("fragment:a", [])
  const b = { ...a, provenance: [{ source: "other.json" }] }
  const build = (...entities: EntityInput[]) => buildSemanticIndex([], { digest, entities })
  const one = build(a).index.entities[0]!.variants[0]!
  const { index, diagnostics } = build(a, b)
  assert.deepEqual(diagnostics, [])
  assert.equal(canonicalJson(index), canonicalJson(build(b, a).index))
  const merged = index.entities[0]!.variants[0]!
  assert.equal(merged.factRevision, one.factRevision)
  assert.notEqual(merged.provenanceRevision, one.provenanceRevision)
  assert.deepEqual(
    decodeSemanticShard(JSON.parse(encodeSemanticShards(index, { digest }).files[0]!.text))
      .entities,
    index.entities,
  )
  const relation = { type: "references" as const, target: a.id }
  assert.equal(
    build({
      ...a,
      relations: [
        { ...relation, order: 0 },
        { ...relation, order: 1 },
      ],
    }).diagnostics[0]?.code,
    "DOCS_RELATION_CONFLICT",
  )
  assert.notEqual(contextKey({ a: "v,b=x" }), contextKey({ a: "v", b: "x" }))
})

test("the Site and blog publish the shared sign-in content alongside generated operation references", async () => {
  const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises")
  const { resolve } = await import("node:path")
  const { buildSite, execute } = await import("../packages/cli/src/operations.ts")
  const { createSemanticLoader } = await import("@docs-sdk-dev/reader")
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "content-host-"))
  try {
    await cp("examples/content/content", resolve(root, "content"), { recursive: true })
    await cp("examples/content/src", resolve(root, "src"), { recursive: true })
    await writeFile(resolve(root, "package.json"), JSON.stringify({ type: "module" }))
    await cp("examples/content/docs.config.ts", resolve(root, "docs.config.ts"))
    const config = resolve(root, "docs.config.ts")
    const source = await readFile(config, "utf8")
    await buildSite(root)
    const file = (path: string) => readFile(resolve(root, "dist/site", path), "utf8")
    const manifest = JSON.parse(await file("manifest.json")) as Manifest
    const { blogSite } = await import("../examples/blog/src/site.ts")
    const base = new URL("https://example.test/notebook/")
    const blog = await blogSite(base)
    const blogHelp = await (await blog(new Request(new URL("help/en/", base)))).text()
    const guide = manifest.documents.find(
      (doc: { key: string; route: string }) => doc.route === "/guide/locale/en/help/",
    )
    assert.ok(guide)
    const siteHelp = await file(guide.route.slice(1) + "index.html")
    for (const published of [blogHelp, siteHelp]) {
      assert.match(published, /POST \/session/)
      assert.match(published, /account token/)
    }
    assert.equal(manifest.documents.length, 4)
    const spec = await file("downloads/sessions.openapi.json")
    assert.equal(
      spec,
      await readFile(resolve(root, "content/sources/sessions.openapi.json"), "utf8"),
    )
    assert.equal(manifest.sources![0].assets![0].revision, digest(spec))
    const inventory = JSON.parse(await file("artifacts.json")) as {
      files: Record<string, { sha256: string }>
    }
    assert.equal(inventory.files["downloads/sessions.openapi.json"].sha256, digest(spec))
    assert.deepEqual(
      manifest.sources![0].reads.map((item: { path: string }) => item.path),
      [
        "content/sources/auth/en.md",
        "content/sources/auth/zh.md",
        "content/sources/help.json",
        "content/sources/sessions.openapi.json",
      ],
    )
    assert.match(siteHelp, /<strong>account token<\/strong>/)
    const loader = createSemanticLoader(manifest.semantic!, file)
    const relatedHelp = await loader.relations("api:sessions/signIn", {
      type: "references",
      context: { locale: "en" },
    })
    assert.deepEqual(
      relatedHelp.map((edge) => [edge.target, edge.provenance[0]?.source]),
      [["document:guide/help", "content/sources/related-help.json"]],
    )
    assert.deepEqual(
      await loader.relations("api:sessions/signIn", {
        type: "references",
        context: { locale: "zh" },
      }),
      [],
    )
    const trace = await loader.trace("document:guide/help", { locale: "en" })
    assert.ok(
      trace.status === "exact" &&
        trace.value.some(
          (step) =>
            step.entity === "api:sessions/signIn" &&
            step.provenance[0]?.source === "content/sources/sessions.openapi.json",
        ),
    )
    const { impact } = await import("../packages/cli/src/impact.ts")
    await writeFile(config, source.replace("encode(spec.text)", 'encode(spec.text + " ")'))
    const report = await impact(root)
    assert.ok(report.mode === "semantic")
    assert.deepEqual(report.sourceAssets, ["downloads/sessions.openapi.json"])
    const consumers = (manifest.documents as { route: string }[])
      .filter((doc) => doc.route.startsWith("/api/"))
      .map((doc) => ({ route: doc.route, sections: ["schema-download"] }))
      .sort((a, b) => a.route.localeCompare(b.route))
    assert.equal(consumers.length, 2)
    for (const consumer of consumers)
      assert.match(
        await file(consumer.route.slice(1) + "index.html"),
        /href="\/downloads\/sessions\.openapi\.json"/,
      )
    const expectedAsset = { path: "/downloads/sessions.openapi.json", documents: consumers }
    assert.deepEqual("assetDependants" in report && report.assetDependants, [
      { ...expectedAsset, change: "modified" },
    ])
    assert.deepEqual(report.entities, {})
    assert.notEqual(report.recommendation, "none")
    await writeFile(
      config,
      source.replace(
        "assets: [{ path: openApiDownload, bytes: new TextEncoder().encode(spec.text) }]",
        "assets: []",
      ),
    )
    const removed = await impact(root)
    assert.deepEqual("assetDependants" in removed && removed.assetDependants, [
      { ...expectedAsset, change: "removed" },
    ])
    await writeFile(config, source)
    for (const path of ["downloads", "manifest.json"]) {
      if (path === "downloads") {
        await mkdir(resolve(root, "public"))
        await writeFile(resolve(root, "public/downloads"), "")
      } else {
        await rm(resolve(root, "public/downloads"))
        await writeFile(config, source.replace("downloads/sessions.openapi.json", path))
      }
      const validation = await execute(root, { operation: "docs.validate", input: {} }, ["read"])
      assert.equal(validation.diagnostics[0]?.code, "DOCS_PUBLIC_CONFLICT")
    }
    await writeFile(
      config,
      source.replace(
        "export default {",
        'export default { entities: [{ id: "article:sign-in", type: "article", data: "conflict", provenance: [] }],',
      ),
    )
    const result = await execute(root, { operation: "docs.validate", input: {} }, ["read"])
    assert.equal(
      result.diagnostics[0]?.code,
      "DOCS_ENTITY_CONFLICT",
      JSON.stringify(result.diagnostics),
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("verified shard reads reject mixed revisions, retry transient errors, and read earlier shard payloads", async () => {
  const { createSemanticLoader } = await import("@docs-sdk-dev/reader")
  const { index } = buildSemanticIndex([], { digest, entities: [fragment("fragment:a", [])] })
  const { pointer, files } = encodeSemanticShards(index, { digest })
  let bytes = files[0]!.text + " "
  const loader = createSemanticLoader(pointer, async () => bytes, { digest })
  await assert.rejects(loader.entity("fragment:a"), { code: "DOCS_SHARD_INVALID" })
  bytes = files[0]!.text
  assert.ok(await loader.entity("fragment:a"))
  const old = JSON.parse(bytes) as {
    entities: { variants: { factRevision?: string; provenanceRevision?: string }[] }[]
  }
  delete old.entities[0].variants[0].factRevision
  delete old.entities[0].variants[0].provenanceRevision
  const oldBytes = canonicalJson(old)
  const shards = { a: { path: files[0]!.path, revision: digest(oldBytes) } }
  const legacy = createSemanticLoader(
    { ...pointer, shards, revision: digest(canonicalJson(shards)) },
    async () => oldBytes + "\n",
    { digest },
  )
  assert.equal((await legacy.entity("fragment:a"))?.variants[0]?.factRevision, undefined)
})

test("relation order and moved evidence appear in separate semantic diff fields", async () => {
  const { diffSemanticIndexes } = await import("@docs-sdk-dev/core")
  const snapshot = (order: number, line: number) =>
    buildSemanticIndex([], {
      digest,
      entities: [
        {
          ...fragment("fragment:a", []),
          provenance: [{ source: "a.md", range: { start: line, end: line } }],
          relations: [{ type: "references", target: "fragment:a", order }],
        },
      ],
    }).index
  const before = snapshot(0, 1)
  const after = snapshot(1, 2)
  const diff = diffSemanticIndexes(before, after)
  assert.deepEqual(diff.entities, {})
  assert.equal(diff.relations[0]?.change, "modified")
  assert.deepEqual(
    diff.evidence.map((item) => item.id),
    ["fragment:a", before.relations[0]!.id].sort(),
  )
  assert.notEqual(before.relations[0]?.factRevision, after.relations[0]?.factRevision)
  assert.equal(diffSemanticIndexes(before, snapshot(0, 2)).relations.length, 0)
})

test("placements replace root slots independently and track just the selected content", () => {
  const part = (id: string, value: string) => fragment(id, [{ type: "markdown", value }])
  const fallback = part("fragment:default", "Read the **guide**.")
  const support = part("fragment:support", "Ask **support**.")
  const root = fragment(view.document, [
    { type: "slot", name: "action", fallback: [{ type: "include", target: fallback.id }] },
  ])
  const index = reader(root, fallback, support)
  const guide = composeView(view, index)
  const panel = composeView(
    { ...view, id: "panel", overrides: { action: [{ type: "include", target: support.id }] } },
    index,
  )
  const compact = composeView({ ...view, id: "compact", overrides: { action: [] } }, index)
  assert.match(projectContent(guide.content).markdown, /Read the \*\*guide\*\*/)
  const output = projectContent(panel.content)
  assert.match(output.html, /Ask <strong>support<\/strong>/)
  assert.doesNotMatch(output.markdown, /guide/)
  assert.deepEqual(compact.content.blocks, [])
  assert.deepEqual(
    panel.dependencies.map((dep) => dep.entity),
    [view.document, support.id],
  )
  assert.deepEqual(
    affectedViews([guide, panel, compact], reader(root, fallback, part(support.id, "Updated"))),
    ["panel"],
  )
  assert.throws(() => composeView({ ...view, overrides: { typo: [] } }, index), {
    code: "DOCS_CONTENT_SLOT",
  })
  const reduced = composeView(
    {
      ...view,
      overrides: {
        action: [{ type: "custom", name: "badge", attrs: null, fallbackText: "Support" }],
      },
    },
    index,
  )
  assert.deepEqual(
    reduced.content.losses?.map((loss) => loss.source),
    [view.id, view.id],
  )
})

test("slot overrides are local, can suppress defaults, and read only selected dependencies", () => {
  const part = fragment("fragment:part", [
    { type: "slot", name: "action", fallback: [{ type: "include", target: "fragment:default" }] },
  ])
  const use = (overrides: object) =>
    reader(fragment(view.document, [{ type: "include", target: part.id, overrides }]), part)
  const suppressed = composeView(view, use({ action: [] }))
  assert.deepEqual(suppressed.content.blocks, [])
  assert.deepEqual(
    suppressed.dependencies.map((read) => read.entity),
    [view.document, part.id],
  )
  assert.throws(() => composeView(view, use({})), /fragment:default/)
  assert.throws(() => composeView(view, use({ action: [], typo: [] })), /Unknown slot typo/)
  assert.throws(
    () => composeView(view, use({ action: [{ type: "include", target: view.document }] })),
    /fragment:a -> fragment:part -> fragment:a/,
  )
  assert.equal(
    isContentTree({
      schemaVersion: 1,
      blocks: [{ type: "slot", name: "a", fallback: [{ type: "slot", name: "b", fallback: [] }] }],
    }),
    false,
  )
})

test("a Fumadocs page feeds a locally customized help view and a frozen release fragment", async () => {
  const { faqFragment } = await import("../examples/content/src/faq-fragment.ts")
  const { readFile } = await import("node:fs/promises")
  const path = "tests/fixtures/fumadocs/content/docs/faq.md"
  const original = await readFile(path, "utf8")
  const { help, release, shortcut } = faqFragment(path, original)
  assert.match(shortcut, /\[FAQ: common questions\]\(\/docs\/faq\)/)
  assert.doesNotMatch(shortcut, /MIT license/)
  assert.match(help, /MIT license/)
  assert.match(help, /Contact the support team/)
  assert.doesNotMatch(help, /title:/)
  assert.equal(release.sources[0]?.provenance[0]?.source, path)
  assert.match(faqFragment(path, original.replace("MIT", "ISC")).help, /ISC license/)
  assert.match(projectContent(release.content).markdown, /MIT license/)
  assert.equal(original, await readFile(path, "utf8"))
})

test("structured tables round-trip alignment, empty cells, escaped pipes and marks with exact source ranges", () => {
  const source =
    "Intro.\n\n| Key | Example |\n| :--- | ---: |\n| **token** | `a\\|b` |\n| empty | |"
  const parsed = parseContentMarkdown(source)
  const table = parsed.content.blocks[1]!
  assert.ok(table.type === "table")
  assert.deepEqual(table.align, ["left", "right"])
  assert.deepEqual(table.rows[2]![1], [])
  const range = parsed.ranges[1]!
  assert.equal(source.slice(range.start, range.end), source.slice(8))
  assert.ok(isContentTree(parsed.content))
  const result = projectContent(parsed.content)
  assert.match(result.html, /<table>/)
  assert.match(result.html, /<code>a\|b<\/code>/)
  assert.deepEqual(parseContentMarkdown(result.markdown).content, parsed.content)
  for (const change of [{ rows: [] }, { align: ["bogus", null] }, { rows: [[[]]] }])
    assert.equal(isContentTree({ schemaVersion: 1, blocks: [{ ...table, ...change }] }), false)
  const unsupported = "| Name |\n| --- |\n| <kbd>Docs</kbd> |"
  assert.deepEqual(parseContentMarkdown(unsupported).content.blocks, [
    { type: "markdown", value: unsupported },
  ])
})

test("structured lists retain nested tasks, start numbers, loose paragraphs and opaque source fallback", () => {
  const original =
    "3. Collect **credentials**\n   - [x] Find token\n   - [ ] Copy token\n\n4. Publish\n\n   Keep the receipt."
  const parsed = parseContentMarkdown(original)
  const list = parsed.content.blocks[0]!
  assert.ok(list.type === "list" && list.start === 3 && list.spread)
  const nested = list.items[0]!.blocks[1]!
  assert.ok(nested.type === "list")
  assert.deepEqual(
    nested.items.map((item) => item.checked),
    [true, false],
  )
  assert.ok(isContentTree(parsed.content))
  const output = projectContent(parsed.content)
  assert.match(output.html, /<ol start="3">/)
  assert.match(output.html, /type="checkbox"/)
  assert.deepEqual(parseContentMarkdown(output.markdown).content, parsed.content)
  const unsupported = "- Read this\n  - <kbd>reference</kbd>"
  assert.deepEqual(parseContentMarkdown(unsupported).content.blocks, [
    { type: "markdown", value: unsupported },
  ])
  for (const invalid of [
    { ordered: false, start: 3 },
    { items: [] },
    { items: [{ blocks: [{ type: "slot" }] }] },
  ])
    assert.equal(isContentTree({ schemaVersion: 1, blocks: [{ ...list, ...invalid }] }), false)
})

test("a procedure keeps structured headings, quotes, code and tables inside the same list item", () => {
  const source =
    "2. ## Check access\n\n   > Read carefully.\n\n   ```sh\n   gate status\n   ```\n\n   | Gate | Status |\n   | --- | --- |\n   | East | Open |"
  const { content } = parseContentMarkdown(source)
  const list = content.blocks[0]!
  assert.ok(list.type === "list")
  assert.deepEqual(
    list.items[0]!.blocks.map((block) => block.type),
    ["heading", "blockquote", "codeBlock", "table"],
  )
  assert.ok(isContentTree(JSON.parse(JSON.stringify(content))))
  const output = projectContent(content)
  assert.deepEqual(parseContentMarkdown(output.markdown).content, content)
  assert.match(output.html, /<li>[\s\S]*<table>[\s\S]*<\/table>[\s\S]*<\/li>/)
})

test("direct links and images retain titles and nested marks across Markdown, JSON and sanitized HTML", () => {
  const source = '[See **guide** and ![map](/map.svg "Map")](/help "Help")'
  const parsed = parseContentMarkdown(source).content
  assert.ok(isContentTree(JSON.parse(JSON.stringify(parsed))))
  const block = parsed.blocks[0]!
  assert.ok(block.type === "paragraph" && block.children[0]?.type === "link")
  const link = block.children[0]
  assert.equal(link.title, "Help")
  assert.deepEqual(link.children.at(-1), {
    type: "image",
    url: "/map.svg",
    alt: "map",
    title: "Map",
  })
  const output = projectContent(parsed)
  assert.deepEqual(parseContentMarkdown(output.markdown).content, parsed)
  assert.match(output.html, /<a href="\/help" title="Help">See <strong>guide<\/strong>/)
  assert.ok(
    !isContentTree({
      schemaVersion: 1,
      blocks: [
        { ...block, children: [{ ...link, children: [{ type: "strong", children: [link] }] }] },
      ],
    }),
  )
  const unsafe = projectContent(
    parseContentMarkdown("[open](javascript:example) ![image](javascript:example)").content,
  )
  assert.doesNotMatch(unsafe.html, /(?:href|src)="javascript:/)
})

test("fragment parameters are typed per instance, preserve false and null, and freeze when detached", () => {
  const part = {
    ...fragment("fragment:part", []),
    data: {
      schemaVersion: 1,
      parameters: {
        caption: { type: "string" },
        visible: { type: "boolean", default: true },
        count: { type: "number", nullable: true, default: 3 },
      },
      blocks: [{ type: "custom", name: "display", attrs: null }],
    },
  }
  const extensions = new Map<string, import("@docs-sdk-dev/core/content").BlockProjection>([
    [
      "display",
      {
        project(_attrs, _read, args = {}) {
          return [
            {
              type: "paragraph",
              children: [
                { type: "text", value: JSON.stringify([args.caption, args.visible, args.count]) },
              ],
            },
          ]
        },
      },
    ],
  ])
  const instance = (args: Record<string, string | number | boolean | null>) => ({
    type: "include" as const,
    target: part.id,
    arguments: args,
  })
  const one = instance({ caption: "one", visible: false, count: null }),
    two = instance({ caption: "two" })
  const index = reader(fragment(view.document, [one, two]), part)
  const result = composeView(view, index, extensions)
  assert.deepEqual(
    result.content.blocks.map((block) => block.type === "paragraph" && block.children[0]),
    [
      { type: "text", value: '["one",false,null]' },
      { type: "text", value: '["two",true,3]' },
    ],
  )
  const detached = detachFragment(one, view.context, index, extensions)
  assert.deepEqual(detached.content.blocks, result.content.blocks.slice(0, 1))
  const invalid: Parameters<typeof instance>[0][] = [
    {},
    { caption: null },
    { caption: "ok", unknown: true },
    { caption: "ok", count: "3" },
  ]
  for (const args of invalid)
    assert.throws(() => detachFragment(instance(args), {}, index, extensions), {
      code: "DOCS_CONTENT_ARGUMENT",
    })
  assert.equal(
    isContentTree({ ...part.data, parameters: { count: { type: "number", default: false } } }),
    false,
  )
})

test("linked facts resolve in context without expansion and use the placement's destination", () => {
  const target = fragment("fragment:part", [{ type: "include", target: "fragment:missing" }], {
    locale: "zh",
  })
  const ref = { type: "reference", label: "Details", target: target.id }
  const index = reader(target, fragment(view.document, [ref]))
  const links = { [target.id]: "/manual/details" }
  const composed = composeView({ ...view, links }, index)
  assert.match(projectContent(composed.content).html, /href="\/manual\/details">Details/)
  assert.deepEqual(
    composed.dependencies.map((dep) => dep.entity),
    [view.document, target.id],
  )
  assert.throws(() => composeView(view, index), { code: "DOCS_CONTENT_PLACEMENT" })
  assert.throws(() => composeView({ ...view, context: { locale: "en" }, links }, index), {
    code: "DOCS_CONTENT_REFERENCE",
  })
  assert.throws(
    () =>
      composeView(
        { ...view, links },
        reader(target, fragment(view.document, [{ ...ref, factRevision: "old" }])),
      ),
    { code: "DOCS_CONTENT_PIN" },
  )
  const doc = {
    id: "document:help/page",
    type: "document",
    data: { route: "/help/page/" },
    provenance: [],
  }
  const canonical = composeView(
    view,
    reader(doc, fragment(view.document, [{ ...ref, target: doc.id }])),
  )
  assert.match(projectContent(canonical.content).html, /href="\/help\/page\/"/)
})

test("custom block migrations run on copies and can be committed against a stable editor address", async () => {
  const { upgradeCustomBlock } = await import("@docs-sdk-dev/core/content")
  const { createMemoryContentStore, createEditSession } = await import("@docs-sdk-dev/core/edit")
  type Schema = import("@docs-sdk-dev/core/content").CustomBlockSchema
  const old = {
    blockId: "location",
    type: "custom" as const,
    name: "venue",
    attrs: { label: "Garden" },
  }
  type Value = import("@docs-sdk-dev/core/content").JsonValue
  const schema: Schema = {
    version: 3,
    validate: (attrs) => typeof attrs === "string",
    migrations: new Map<number, (attrs: Value) => Value>([
      [
        1,
        (attrs) => {
          const data = attrs as { label: string }
          data.label += " gate"
          return data
        },
      ],
      [2, (attrs) => (attrs as { label: string }).label],
    ]),
  }
  const upgraded = upgradeCustomBlock(old, schema)
  assert.deepEqual(upgraded, { ...old, attrs: "Garden gate", version: 3 })
  assert.deepEqual(old.attrs, { label: "Garden" })
  assert.deepEqual(upgradeCustomBlock(upgraded, schema), upgraded)
  assert.throws(() => upgradeCustomBlock({ ...old, version: 4 }, schema), {
    code: "DOCS_BLOCK_SCHEMA",
  })
  assert.throws(
    () => upgradeCustomBlock(old, { ...schema, migrations: new Map() }),
    /Missing venue migration/,
  )
  assert.throws(
    () => upgradeCustomBlock({ ...old, version: 3 }, schema),
    /Invalid venue attributes/,
  )
  const db = createMemoryContentStore(digest)
  const start = await db.commit("page", null, {
    format: "blocks",
    content: { schemaVersion: 1, blocks: [old] },
  })
  const session = createEditSession(start, db)
  session.apply([{ type: "block.replace", blockId: "location", block: upgraded }])
  const saved = await session.commit()
  assert.deepEqual(saved.value, {
    format: "blocks",
    content: { schemaVersion: 1, blocks: [upgraded] },
  })
  assert.deepEqual((await db.read("page", start.revision))?.value, start.value)
})

test("whole-document block upgrades retain ownership across slot defaults and nested overrides", async () => {
  const { upgradeContentBlocks } = await import("@docs-sdk-dev/core/content")
  const { createMemoryContentStore } = await import("@docs-sdk-dev/core/edit")
  const note = { type: "custom" as const, name: "note", attrs: { text: "Open" } }
  const other = { ...note, name: "host.private" }
  const tree: import("@docs-sdk-dev/core/content").ContentTree = {
    schemaVersion: 1,
    blocks: [
      { ...note, blockId: "intro" },
      {
        type: "slot",
        name: "sidebar",
        fallback: [
          {
            type: "include",
            target: "fragment:hours",
            factRevision: "pinned",
            overrides: { footer: [note, other] },
          },
        ],
      },
    ],
  }
  const schemas = new Map<string, import("@docs-sdk-dev/core/content").CustomBlockSchema>([
    [
      "note",
      {
        version: 2,
        validate: (attrs) => typeof attrs === "string",
        migrations: new Map([[1, (attrs) => (attrs as { text: string }).text]]),
      },
    ],
  ])
  const store = createMemoryContentStore(digest)
  const old = await store.commit("article", null, { format: "blocks", content: tree })
  const next = upgradeContentBlocks(tree, schemas)
  const updated = { ...note, version: 2, attrs: "Open" }
  assert.deepEqual(next.blocks, [
    { ...updated, blockId: "intro" },
    {
      type: "slot",
      name: "sidebar",
      fallback: [
        {
          type: "include",
          target: "fragment:hours",
          factRevision: "pinned",
          overrides: { footer: [updated, other] },
        },
      ],
    },
  ])
  assert.deepEqual(upgradeContentBlocks(next, schemas), next)
  await store.commit("article", old.revision, { format: "blocks", content: next })
  assert.deepEqual((await store.read("article", old.revision))?.value, {
    format: "blocks",
    content: tree,
  })
  schemas.set("host.private", { version: 9, validate: () => false })
  assert.throws(() => upgradeContentBlocks(tree, schemas), /Missing host.private migration/)
  assert.equal(note.attrs.text, "Open")
})

test("portable code retains its text, fence metadata and the original source range", () => {
  const source = '~~~~ts title="example.ts"\n  <tag>\n```\n\n~~~~'
  const parsed = parseContentMarkdown(source)
  const block = {
    type: "codeBlock" as const,
    value: "  <tag>\n```\n",
    language: "ts",
    meta: 'title="example.ts"',
  }
  assert.deepEqual(parsed.content.blocks, [block])
  assert.deepEqual(parsed.ranges, [{ start: 0, end: source.length }])
  for (const candidate of [
    block,
    { type: "codeBlock" as const, value: "" },
    { type: "codeBlock" as const, value: "\n  a  \n\n" },
  ]) {
    const content = { schemaVersion: 1 as const, blocks: [candidate] }
    assert.ok(isContentTree(content))
    assert.deepEqual(parseContentMarkdown(projectContent(content).markdown).content, content)
  }
  for (const attrs of [{ language: "a b" }, { language: "ts", meta: "a\nb" }, { meta: "orphan" }])
    assert.ok(
      !isContentTree({ schemaVersion: 1, blocks: [{ type: "codeBlock", value: "", ...attrs }] }),
    )
})

test("portable MDX keeps all tab panels and Markdown source ranges through a nested host alias", async () => {
  const { parseContentMdx, parseContentMarkdown } = await import("@docs-sdk-dev/core/content")
  const prose = "## 安裝\n\nKeep `<Panel>` verbatim."
  const tabs =
    '<Tabs>\n<Panel value="Alpha">\n\nFirst choice.\n\n</Panel>\n<Panel value="Beta">\n\nSecond choice.\n\n</Panel>\n</Tabs>'
  const raw = prose + "\n\n" + tabs
  const result = parseContentMdx(raw, { aliases: new Map([["Panel", "Tab"]]) })
  assert.deepEqual(result.content.blocks.slice(0, 2), parseContentMarkdown(prose).content.blocks)
  assert.equal(result.source.slice(result.ranges[2]!.start, result.ranges[2]!.end), tabs)
  const output = projectContent(result.content)
  assert.match(output.markdown, /Alpha[\s\S]*First choice[\s\S]*Beta[\s\S]*Second choice/)
  assert.match(output.html, /First choice/)
  assert.equal(result.losses.length, 1)
})

test("projection receipts follow the selected fragment through composition, JSON and detachment", async () => {
  const { parseContentMdx } = await import("@docs-sdk-dev/core/content")
  const parsed = parseContentMdx("# Note\n\n<Callout>\n\nAct now.\n\n</Callout>", {
    file: "warning.mdx",
  })
  const part = fragment("fragment:note", parsed.content.blocks)
  const root = fragment(view.document, [
    { type: "slot", name: "note", fallback: [{ type: "include", target: part.id }] },
  ])
  const index = reader(part, root)
  const detached = detachFragment({ type: "include", target: root.id }, {}, index)
  const restored = JSON.parse(JSON.stringify(detached.content)) as unknown
  assert.ok(isContentTree(restored))
  const reused = composeView(view, reader(fragment(root.id, restored.blocks)))
  assert.deepEqual(projectContent(reused.content).losses, parsed.losses)
  assert.deepEqual(
    projectContent({ schemaVersion: 1, blocks: [parsed.content.blocks[0]!] }).losses,
    [],
  )
  assert.deepEqual(
    composeView({ ...view, overrides: { note: [] } }, index).content.losses,
    undefined,
  )
  assert.deepEqual(
    projectContent({
      schemaVersion: 1,
      blocks: [
        {
          type: "blockquote",
          blocks: [{ type: "paragraph", children: [], losses: parsed.losses }],
        },
      ],
    }).losses,
    parsed.losses,
  )
  const changed = fragment(
    part.id,
    parseContentMdx("# Note\n\n<Callout>\n\nAct now.\n\n</Callout>", { file: "moved.mdx" }).content
      .blocks,
  )
  const selected = composeView(view, index),
    suppressed = composeView({ ...view, id: "plain", overrides: { note: [] } }, index)
  assert.deepEqual(affectedViews([selected, suppressed], reader(changed, root)), [view.id])
  assert.ok(
    !isContentTree({
      schemaVersion: 1,
      blocks: [{ type: "paragraph", children: [], losses: [{ ...parsed.losses[0], line: 0 }] }],
    }),
  )
})

test("a host without a custom projection shows the source-owned text alternative and reports both target losses", async () => {
  const opaque = {
    type: "custom",
    name: "catalog.price",
    version: 3,
    attrs: { cents: 1200 },
    fallbackText: "Price <today>: **12**",
  }
  const template = fragment("fragment:template", [{ type: "slot", name: "price", fallback: [] }])
  const article = {
    ...fragment("fragment:a", [
      { type: "include", target: template.id, overrides: { price: [opaque] } },
    ]),
    provenance: [{ source: "catalog.json" }],
  }
  const source = reader(template, article)
  const result = composeView(view, source)
  const output = projectContent(result.content)
  assert.match(output.html, /Price &#x3C;today>|Price &lt;today&gt;|Price &#x3C;today&#x3E;/)
  assert.doesNotMatch(output.html, /<strong>|<today>/)
  assert.deepEqual(
    output.losses.map((loss) => [loss.target, loss.kind, "source" in loss && loss.source]),
    [
      ["web", "custom-block", "catalog.json"],
      ["markdown", "custom-block", "catalog.json"],
    ],
  )
  assert.deepEqual(
    projectContent(detachFragment({ type: "include", target: article.id }, {}, source).content)
      .losses,
    output.losses.map((loss) => ({ ...loss, message: loss.message.replace("guide", article.id) })),
  )
  const compiler = createCompiler(async () => {
    throw new Error("Unexpected file read")
  })
  const [page] = await compiler.collection(
    {
      id: "catalog",
      scope: "catalog",
      template: {
        id: "price",
        source: "catalog.ts",
        sections: [
          {
            id: "price",
            build: () => ({
              markdown: output.markdown,
              losses: result.content.losses,
            }),
          },
        ],
      },
    },
    [{ id: "entry", title: "Price", data: {} }],
    { definitionRevision: "1" },
  )
  assert.deepEqual(page!.sections[0]!.artifacts[0]!.losses, output.losses)
  assert.equal(opaque.version, 3)
})

test("deleted wording remains a portable mark through Markdown, native JSON and HTML", () => {
  const parsed = parseContentMarkdown("Use ~~the **old** name~~ here.")
  const content = JSON.parse(JSON.stringify(parsed.content)) as unknown
  assert.ok(isContentTree(content))
  assert.deepEqual(content.blocks[0], {
    type: "paragraph",
    children: [
      { type: "text", value: "Use " },
      {
        type: "strikethrough",
        children: [
          { type: "text", value: "the " },
          { type: "strong", children: [{ type: "text", value: "old" }] },
          { type: "text", value: " name" },
        ],
      },
      { type: "text", value: " here." },
    ],
  })
  const projected = projectContent(
    composeView(view, reader(fragment("fragment:a", content.blocks))).content,
  )
  assert.match(projected.html, /<del>the <strong>old<\/strong> name<\/del>/)
  assert.deepEqual(parseContentMarkdown(projected.markdown).content, parsed.content)
})

test("nested quotes keep typed blocks and preserve a whole unsupported quotation as source", () => {
  const source = "> An **observation**\n>\n> > A second observer\n>\n> - first\n> - second"
  const parsed = parseContentMarkdown(source).content
  const quote = parsed.blocks[0]!
  assert.ok(quote.type === "blockquote")
  assert.deepEqual(
    quote.blocks.map((block) => block.type),
    ["paragraph", "blockquote", "list"],
  )
  assert.ok(isContentTree(JSON.parse(JSON.stringify(parsed))))
  const output = projectContent(parsed)
  assert.match(output.html, /<blockquote>/)
  assert.deepEqual(parseContentMarkdown(output.markdown).content, parsed)
  assert.deepEqual(parseContentMarkdown(">").content.blocks, [{ type: "blockquote", blocks: [] }])
  const adjacent = parseContentMarkdown("> - first list\n>\n> * second list").content
  assert.deepEqual(parseContentMarkdown(projectContent(adjacent).markdown).content, adjacent)
  const raw = "> Original\r\n>\r\n> <span>Keep markup</span>"
  assert.deepEqual(parseContentMarkdown(raw).content.blocks, [{ type: "markdown", value: raw }])
  assert.ok(
    !isContentTree({
      schemaVersion: 1,
      blocks: [{ type: "blockquote", blocks: [{ type: "include", target: "fragment:a" }] }],
    }),
  )
})

test("document projection preserves sibling lists across fragment composition and opaque source", () => {
  const source =
    "- first\n\n* second\n\n<div data-note='original'>Raw</div>\n\n1. third\n\n2) fourth"
  const parsed = parseContentMarkdown(source)
  const output = projectContent(parsed.content)
  assert.deepEqual(parseContentMarkdown(output.markdown).content, parsed.content)
  assert.match(output.markdown, /<div data-note='original'>Raw<\/div>/)
  assert.equal(output.html.match(/<ul>/g)?.length, 2)
  assert.equal(output.html.match(/<ol\b/g)?.length, 2)
  const facts = reader(
    fragment("fragment:a", [
      { type: "include", target: "fragment:b" },
      { type: "include", target: "fragment:c" },
    ]),
    fragment("fragment:b", [parsed.content.blocks[0]]),
    fragment("fragment:c", [parsed.content.blocks[1]]),
  )
  const composed = projectContent(composeView(view, facts).content)
  assert.equal(parseContentMarkdown(composed.markdown).content.blocks.length, 2)
})

test("explicit line breaks survive editing and Markdown projection in paragraphs, headings and table cells", () => {
  const parsed = parseContentMarkdown("North  \nGate").content
  const paragraph = parsed.blocks[0]!
  assert.ok(paragraph.type === "paragraph")
  assert.deepEqual(paragraph.children, [
    { type: "text", value: "North" },
    { type: "hardBreak" },
    { type: "text", value: "Gate" },
  ])
  const children = [...paragraph.children, { type: "hardBreak" as const }]
  const content = {
    schemaVersion: 1 as const,
    blocks: [
      { type: "paragraph" as const, children: [{ type: "hardBreak" as const }] },
      { type: "heading" as const, depth: 2 as const, children },
      { type: "table" as const, align: [null], rows: [[children]] },
    ],
  }
  assert.ok(isContentTree(content))
  const out = projectContent(content)
  assert.deepEqual(out.losses, [])
  assert.match(out.html, /<p><br><\/p>/)
  assert.equal(out.html.match(/<br>/g)?.length, 5)
  assert.deepEqual(parseContentMarkdown(out.markdown).content, content)
  assert.deepEqual(parseContentMarkdown("North\nGate").content.blocks[0], {
    type: "paragraph",
    children: [{ type: "text", value: "North\nGate" }],
  })
  assert.ok(
    projectContent(parseContentMarkdown("North<br class=x>Gate").content).losses.some(
      (loss) => loss.kind === "raw-html",
    ),
  )
})

test("a pinned sign-in publication keeps four placements on their selected edition across a shared source edit", async (t) => {
  const { cp, mkdir, mkdtemp, readFile, rm, writeFile } = await import("node:fs/promises")
  const { resolve } = await import("node:path")
  const { buildSite } = await import("../packages/cli/src/operations.ts")
  const { impact } = await import("../packages/cli/src/impact.ts")
  const { createSemanticLoader, openPinnedReader } = await import("@docs-sdk-dev/reader")
  const { placements, signInView } = await import("../examples/content/src/sign-in.ts")
  const { blogSite } = await import("../examples/blog/src/site.ts")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/sign-in-placements-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const name of ["content", "src", "docs.config.ts"])
    await cp(resolve("examples/content", name), resolve(root, name), { recursive: true })
  await writeFile(resolve(root, "package.json"), JSON.stringify({ type: "module" }))
  async function publish() {
    const build = await buildSite(root)
    const release = await openPinnedReader(build.inventoryRevision, {
      readBytes: (path) => readFile(resolve(root, "dist/revisions", build.buildRevision, path)),
      sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    })
    const graph = createSemanticReader(
      await createSemanticLoader(release.manifest.semantic!, release.readText, {
        digest,
      }).loadAll(),
    )
    const views = placements.flatMap((placement) =>
      ["en", "zh"].map((locale) => signInView(graph, placement, locale)),
    )
    const blog = await blogSite(new URL("https://notebook.example/"), undefined, graph)
    return { release, graph, views, blog }
  }
  const original = await publish()
  const path = resolve(root, "content/sources/auth/zh.md")
  await writeFile(path, (await readFile(path, "utf8")).replaceAll("帐户令牌", "短期令牌"))
  const report = await impact(root)
  assert.deepEqual(report.documents.map((doc) => doc.variant).sort(), [
    "document:api/sign-in@locale=zh",
    "document:guide/help@locale=zh",
  ])
  const updated = await publish()
  assert.deepEqual(
    affectedViews(original.views, updated.graph),
    placements.map((placement) => placement + "/zh"),
  )
  for (const [publication, expected] of [
    [original, "帐户令牌"],
    [updated, "短期令牌"],
  ] as const) {
    for (const [scope, id] of [
      ["guide", "help"],
      ["api", "sign-in"],
    ] as const) {
      const page = await publication.release.reader.read({
        scope,
        id,
        dimensions: { locale: "zh" },
      })
      assert.ok(page)
      assert.ok(page.markdown.includes(expected))
      assert.ok(page.markdown.includes("POST /session"))
    }
    const help = publication.views.find((result) => result.view.id === "help-panel/zh")!
    assert.ok(projectContent(help.content).markdown.includes(expected))
    const response = await publication.blog(new Request("https://notebook.example/help/zh/"))
    assert.equal(response.status, 200)
    assert.ok((await response.text()).includes(expected))
  }
})

test("native annotations retain their source data, validate versioned attributes and preserve visible children", async () => {
  const { parseContentJson } = await import("@docs-sdk-dev/core/content-json")
  const { editorDocument, portableDocument } = await import("../examples/editor/src/adapter.ts")
  const annotation = {
    type: "annotation",
    name: "garden.tag",
    attrs: "Shade",
    children: [{ type: "strong", children: [{ type: "text", value: "shade plants" }] }],
  }
  const table = { type: "table", align: [null], rows: [[[annotation]]] }
  const raw = JSON.stringify({ schemaVersion: 1, blocks: [table] })
  const tree = parseContentJson(raw, "plants.json").content
  const block = tree.blocks[0]!
  assert.ok(block.type === "table")
  const content = { schemaVersion: 1 as const, blocks: [block] }
  const source = "plants.json"
  const fallback = projectContent(content, { source })
  assert.match(fallback.html, /<th><strong>shade plants<\/strong><\/th>/)
  assert.deepEqual(
    fallback.losses.map((loss) => [loss.target, loss.kind, loss.source]),
    [
      ["web", "custom-mark", source],
      ["markdown", "custom-mark", source],
    ],
  )
  assert.equal(
    projectContent(
      { schemaVersion: 1, blocks: [{ type: "markdown", value: "Use {id} here." }] },
      { source: "original.mdx" },
    ).html.trim(),
    "<p>Use {id} here.</p>",
  )
  assert.deepEqual(portableDocument(editorDocument(tree)), tree)
  const annotations = new Map<string, import("@docs-sdk-dev/core/content").AnnotationProjection>([
    [
      "garden.tag",
      {
        schema: {
          version: 2,
          migrations: new Map([[1, (tag) => ({ tag })]]),
          validate: (attrs) =>
            !!attrs && typeof attrs === "object" && "tag" in attrs && attrs.tag === "Shade",
        },
        project: () => ({ type: "link", url: "/tags/shade/" }),
      },
    ],
  ])
  const projected = projectContent(content, { source, annotations })
  assert.match(projected.html, /<a href="\/tags\/shade\/"><strong>shade plants<\/strong><\/a>/)
  assert.deepEqual(projected.losses, [])
  assert.equal(JSON.stringify(tree), raw)
  const invalid = (child: unknown) => {
    const block = parseContentJson(
      JSON.stringify({ schemaVersion: 1, blocks: [{ type: "paragraph", children: [child] }] }),
    ).content.blocks[0]!
    assert.ok(block.type === "paragraph")
    return () => projectContent({ schemaVersion: 1, blocks: [block] }, { source, annotations })
  }
  assert.throws(invalid({ ...annotation, attrs: false }), {
    code: "DOCS_BLOCK_SCHEMA",
    location: { source },
  })
  assert.throws(invalid({ type: "link", url: "/", children: [annotation] }), {
    code: "DOCS_CONTENT_MARK",
    location: { source },
  })
})

test("block source policy follows the owner through includes, slot overrides, placement overrides and detachment", async () => {
  const block = {
    type: "custom" as const,
    name: "owner.only",
    attrs: "old",
    fallbackText: "Reader alternative",
  }
  const target = fragment("fragment:target", [{ type: "slot", name: "note", fallback: [block] }])
  const parent = fragment(view.document, [
    { type: "include", target: target.id, overrides: { note: [block] } },
  ])
  const source = reader(target, parent)
  const calls: string[] = []
  const owners: import("@docs-sdk-dev/core/content").BlockOrigin[] = []
  const projections = new Map<string, import("@docs-sdk-dev/core/content").BlockProjection>([
    [
      block.name,
      {
        allowsSource(origin) {
          owners.push(origin)
          return origin.kind === "entity" && origin.entity === target.id
        },
        schema: {
          version: 2,
          migrations: new Map([
            [
              1,
              (attrs) => {
                calls.push("migrate")
                return attrs
              },
            ],
          ]),
          validate() {
            calls.push("validate")
            return true
          },
        },
        project() {
          calls.push("project")
          return [{ type: "paragraph", children: [{ type: "text", value: "Owner projection" }] }]
        },
      },
    ],
  ])
  const direct = { ...view, document: target.id }
  assert.match(
    projectContent(composeView(direct, source, projections).content).markdown,
    /Owner projection/,
  )
  assert.deepEqual(calls.splice(0), ["migrate", "validate", "project"])
  const result = composeView(view, source, projections)
  assert.match(projectContent(result.content).markdown, /Reader alternative/)
  assert.deepEqual(
    result.content.losses?.map((loss) => loss.source),
    ["shared.json", "shared.json"],
  )
  const detached = detachFragment({ type: "include", target: parent.id }, {}, source, projections)
  assert.match(projectContent(detached.content).markdown, /Reader alternative/)
  const overridden = composeView({ ...direct, overrides: { note: [block] } }, source, projections)
  assert.deepEqual(
    overridden.content.losses?.map((loss) => loss.source),
    [view.id, view.id],
  )
  assert.throws(
    () =>
      composeView(
        { ...direct, overrides: { note: [{ ...block, fallbackText: undefined }] } },
        source,
        projections,
      ),
    { code: "DOCS_CONTENT_BLOCK_SOURCE", location: { source: view.id } },
  )
  assert.deepEqual(calls, [])
  assert.deepEqual(
    owners.map((owner) => (owner.kind === "entity" ? owner.entity : owner.placement)),
    [target.id, parent.id, parent.id, view.id, view.id],
  )
  const { helpContributions, helpReader, signInView, document } =
    await import("../examples/content/src/help.ts")
  const facts = await helpContributions()
  const imported = facts.map((fact) =>
    fact.id === document
      ? { ...fact, provenance: [...fact.provenance, { source: "partner/help.json" }] }
      : fact,
  )
  const help = signInView(helpReader(imported), "blog", "en")
  assert.match(projectContent(help.content).markdown, /Use the sign-in endpoint/)
  assert.ok(!help.dependencies.some((dep) => dep.entity === "api:sessions/signIn"))
})

test("annotation projections use the original fragment or override owner and freeze on detach", () => {
  const annotation: InlineAnnotation = {
    type: "annotation",
    name: "notebook.tag",
    attrs: "Shade",
    children: [{ type: "strong", children: [{ type: "text", value: "Afternoon shade" }] }],
  }
  const table: LiteralBlock = { type: "table", align: [null], rows: [[[annotation]]] }
  const trusted = {
    ...fragment("fragment:trusted", [{ type: "slot", name: "note", fallback: [table] }]),
    provenance: [{ source: "local/notebook.json" }],
  }
  const importer = {
    ...fragment(view.document, [
      { type: "include", target: trusted.id, overrides: { note: [table] } },
    ]),
    provenance: [{ source: "partner/notebook.json" }],
  }
  const index = reader(trusted, importer)
  const calls: string[] = []
  const annotations = new Map<string, AnnotationProjection>([
    [
      annotation.name,
      {
        allowsSource: (origin) =>
          origin.kind === "entity" &&
          origin.entity === trusted.id &&
          origin.provenance[0]?.source === "local/notebook.json",
        schema: {
          version: 2,
          migrations: new Map([
            [
              1,
              (attrs) => {
                calls.push("migrate")
                return attrs
              },
            ],
          ]),
          validate() {
            calls.push("validate")
            return true
          },
        },
        project() {
          calls.push("project")
          return { type: "link", url: "/tags/Shade/" }
        },
      },
    ],
  ])
  const direct = { ...view, document: trusted.id }
  const resolved = composeView(direct, index, { annotations })
  assert.match(
    projectContent(resolved.content).html,
    /<a href="\/tags\/Shade\/"><strong>Afternoon shade<\/strong><\/a>/,
  )
  assert.deepEqual(calls.splice(0), ["migrate", "validate", "project"])
  const detached = detachFragment({ type: "include", target: trusted.id }, {}, index, {
    annotations,
  })
  assert.deepEqual(calls.splice(0), ["migrate", "validate", "project"])
  assert.equal(detached.sources[0]?.provenance[0]?.source, "local/notebook.json")
  assert.deepEqual(
    projectContent(JSON.parse(JSON.stringify(detached.content))),
    projectContent(resolved.content),
  )

  const composed = composeView(view, index, { annotations })
  const overridden = composeView({ ...direct, overrides: { note: [table] } }, index, {
    annotations,
  })
  const deniedCopy = detachFragment({ type: "include", target: importer.id }, {}, index, {
    annotations,
  })
  const moved = composeView(direct, reader({ ...trusted, provenance: importer.provenance }), {
    annotations,
  })
  for (const [content, source] of [
    [composed.content, "partner/notebook.json"],
    [overridden.content, view.id],
    [deniedCopy.content, "partner/notebook.json"],
    [moved.content, "partner/notebook.json"],
  ] as const) {
    const output = projectContent(content)
    assert.match(output.html, /<th><strong>Afternoon shade<\/strong><\/th>/)
    assert.deepEqual(
      output.losses.map((loss) => [loss.target, loss.kind, loss.source]),
      [
        ["web", "custom-mark", source],
        ["markdown", "custom-mark", source],
      ],
    )
  }
  assert.deepEqual(calls, [])
  const unresolved = composeView(direct, index)
  assert.deepEqual(
    projectContent(unresolved.content, { annotations }).losses.map((loss) => loss.kind),
    ["custom-mark", "custom-mark"],
  )
  assert.deepEqual(calls, [])
})

test("only native media receives a player and surrounding Markdown keeps document-wide definitions", async () => {
  const url = "https://assets.example.org/gate.wav"
  const transcript = {
    title: "Gate [transcript]",
    url: "https://assets.example.org/gate.txt?lang=en#opening",
  }
  const media = { type: "media" as const, kind: "audio" as const, title: "Gate", url, transcript }
  const tree = {
    schemaVersion: 1 as const,
    blocks: [
      { type: "markdown" as const, value: "# Notes\n\n[Gate](" + url + ")\n\n[Details][guide]" },
      media,
      { type: "markdown" as const, value: "# Notes\n\n[guide]: /details" },
    ],
  }
  assert.ok(isContentTree(tree))
  const { editorDocument, portableDocument } = await import("../examples/editor/src/adapter.ts")
  assert.deepEqual(portableDocument(editorDocument(JSON.parse(JSON.stringify(tree)))), tree)
  const output = projectContent(tree)
  assert.equal(output.html.match(/<audio /g)?.length, 1)
  assert.equal(output.html.match(/>Gate<\/a>/g)?.length, 2)
  assert.match(
    output.html,
    /href="https:\/\/assets\.example\.org\/gate\.txt\?lang=en#opening">Gate \[transcript\]/,
  )
  assert.match(
    projectContent(parseContentMarkdown(output.markdown).content).html,
    /Gate \[transcript\]<\/a>/,
  )
  assert.match(output.html, /href="\/details">Details/)
  assert.match(output.html, /id="notes-1"/)
  for (const bad of [
    { ...media, url: "data:text/plain,missing" },
    { ...media, title: "" },
    { ...media, transcript: { ...transcript, url: "file:///gate.txt" } },
    { ...media, transcript: { ...transcript, title: "" } },
  ]) {
    assert.equal(isContentTree({ schemaVersion: 1, blocks: [bad] }), false)
    assert.throws(() => projectContent({ schemaVersion: 1, blocks: [bad] }), {
      code: "DOCS_CONTENT_INVALID",
    })
  }
})

test("value references project exact scalar facts and retain dependency evidence", () => {
  const binding = fragment(view.document, [
    { type: "reference", target: "prop:button#size", select: "default" },
  ])
  const prop = (data: unknown): EntityInput => ({
    id: "prop:button#size",
    type: "prop",
    data,
    provenance: [{ source: "button.tsx" }],
  })
  const initial = composeView(view, reader(binding, prop({ default: false })))
  assert.equal(projectContent(initial.content).markdown.trim(), "false")
  assert.equal(initial.dependencies.at(-1)?.provenance[0]?.source, "button.tsx")
  assert.deepEqual(affectedViews([initial], reader(binding, prop({ default: true }))), [view.id])
  for (const data of [{}, { default: {} }])
    assert.throws(() => composeView(view, reader(binding, prop(data))), {
      code: "DOCS_CONTENT_SELECTOR",
    })
})

test("selected content projections share the portable Markdown tree and report target-specific losses", async () => {
  const { parseContentMarkdown, projectContent, projectTargets } =
    await import("@docs-sdk-dev/core/content")
  const parsed = parseContentMarkdown("## Hello [reader](/guide/)\n\n<b>raw</b>\n").content
  const all = projectContent(parsed)
  const portable = projectTargets(parsed, ["markdown", "search"])
  assert.equal(portable.outputs.markdown, all.markdown)
  assert.match(portable.outputs.search, /Hello reader/)
  assert.equal("html" in portable.outputs, false)
  assert.equal(
    portable.losses.some((item) => item.target === "web"),
    false,
  )
  assert.deepEqual(projectTargets(parsed, ["html"]).outputs, { html: all.html })
})

test("named projection targets preserve output types and consume shared projections", async () => {
  const { defineProjectionTarget, parseContentMarkdown, projectTargets } =
    await import("@docs-sdk-dev/core/content")
  const content = parseContentMarkdown("# Guide\n\nUse the API.").content
  const summary = defineProjectionTarget("summary", (input) => ({
    blocks: input.content.blocks.length,
    text: input.search,
  }))
  const result = projectTargets(content, [summary, "search"])
  const count: number = result.outputs.summary.blocks
  assert.equal(count, content.blocks.length)
  assert.equal(result.outputs.summary.text, result.outputs.search)
  assert.throws(
    () => projectTargets(content, [summary, defineProjectionTarget("summary", () => null)]),
    /Duplicate/,
  )
  assert.throws(() => defineProjectionTarget("html", () => null), /distinct/)
})
