import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { once } from "node:events"
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { createServer } from "node:http"
import { join, resolve } from "node:path"
import test from "node:test"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"
import { contentfulEntries, notionBlocks, sanityDocuments } from "@docs-sdk-dev/core/sources"
import { execute } from "@docs-sdk-dev/cli"
import { buildSite } from "../packages/cli/src/operations.ts"
import { updateGitSource } from "../packages/node/src/source-operations.ts"

const fixture = (name: string) => readFile(resolve("tests/fixtures/cms/" + name + ".json"), "utf8")
const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")

test("three official CMS response formats sync under a lock, then publish independently readable documents and source facts offline", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/cms-source-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await cp("examples/cms", root, { recursive: true })
  await symlink(resolve("node_modules"), join(root, "node_modules"))
  const declarations = JSON.parse(await readFile(join(root, "docs.sources.json"), "utf8")) as {
    sources: Record<string, { request: { groq?: string; version?: string } }>
  }
  const endpoints = ["notion", "sanity", "contentful"] as const
  const responses = new Map(
    await Promise.all(
      ["notion-1", "notion-2", "sanity", "contentful"].map(
        async (key) => [key, await fixture(key)] as const,
      ),
    ),
  )
  const requests: { path: string; header?: string; query: Record<string, string> }[] = []
  const server = createServer((request, response) => {
    if (request.headers.authorization !== "Bearer private-fixture-token") {
      response.writeHead(401).end()
      return
    }
    const url = new URL(request.url!, "http://localhost")
    requests.push({
      path: url.pathname,
      header: request.headers["notion-version"] as string,
      query: Object.fromEntries(url.searchParams),
    })
    const key =
      url.pathname === "/notion"
        ? "notion-" + (url.searchParams.has("start_cursor") ? 2 : 1)
        : url.pathname.slice(1)
    response.setHeader("content-type", "application/json")
    response.end(responses.get(key))
  }).listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const addr = server.address()
  assert.ok(addr && typeof addr === "object")
  for (const name of endpoints)
    Object.assign(declarations.sources[name], {
      url: "http://127.0.0.1:" + addr.port + "/" + name,
      bearerEnv: "DOCS_TEST_CMS_LOCK",
    })
  await writeFile(join(root, "docs.sources.json"), JSON.stringify(declarations))
  const previous = process.env.DOCS_TEST_CMS_LOCK
  t.after(() => {
    if (previous === undefined) delete process.env.DOCS_TEST_CMS_LOCK
    else process.env.DOCS_TEST_CMS_LOCK = previous
  })
  process.env.DOCS_TEST_CMS_LOCK = "private-fixture-token"
  assert.equal(
    (await execute(root, { operation: "sources.sync", input: { name: "notion" } }, ["read"]))
      .status,
    "denied",
  )
  for (const name of endpoints) {
    const result = await updateGitSource(root, name, "sync")
    const lock = await readFile(join(root, result.lock), "utf8")
    assert.ok(!lock.includes("private-fixture-token"))
    if (name === "notion") {
      assert.equal(JSON.parse(lock).notionVersion, "2025-09-03")
      assert.equal(JSON.parse(lock).pages.length, 2)
    }
  }
  assert.deepEqual(
    requests.map((r) => r.path),
    ["/notion", "/notion", "/sanity", "/contentful"],
  )
  assert.equal(requests[1]?.header, "2025-09-03")
  assert.equal(requests[1]?.query.start_cursor, "next-fixture-page")
  assert.equal(requests[2]?.query.query, declarations.sources.sanity.request.groq)
  assert.deepEqual(requests[3]?.query, { content_type: "article", locale: "en-US" })
  delete process.env.DOCS_TEST_CMS_LOCK
  await new Promise<void>((done) => server.close(() => done()))
  for (const name of endpoints) await updateGitSource(root, name, "restore")
  const result = await buildSite(root)
  const reader = await openPinnedReader(result.inventoryRevision, {
    sha256: digest,
    readBytes: (path) => readFile(join(root, result.directory, path)),
  })
  const facts = createSemanticLoader(reader.manifest.semantic!, reader.readText)
  assert.equal(reader.manifest.documents.length, 3)
  for (const [scope, id, body, name] of [
    ["handbook", "handoff", "Record the incoming shift.", "notion"],
    ["articles", "relay", "Review the queue.", "sanity"],
    ["help", "cutover", "Finish the cutover.", "contentful"],
  ]) {
    const doc = await reader.reader.read({ scope: scope!, id: id! })
    assert.ok(doc)
    assert.ok(doc.markdown.includes(body!))
    if (name === "sanity") {
      assert.ok(doc.markdown.includes("https://example.org/operations"))
      assert.ok(doc.markdown.includes("**Review the queue.**"))
    }
    if (name === "notion") assert.ok(doc.markdown.includes("## Shift notes"))
    const edges = await facts.relations("section:" + scope + "/" + id + "#body", {
      type: "derivedFrom",
    })
    assert.ok(edges.some((edge) => edge.target === "cms:" + scope + "/" + id))

    const fact = await facts.resolve("cms:" + scope + "/" + id, {})
    assert.equal(fact.status, "exact")
    if (fact.status !== "exact") throw Error("Missing CMS record")
    const data = fact.value.data as { provider: string; original: unknown; remoteId: string }
    const expected =
      name === "notion"
        ? ["notion-1", "notion-2"].flatMap(
            (key) => (JSON.parse(responses.get(key)!) as { results: unknown[] }).results,
          )
        : (JSON.parse(responses.get(name!)!) as Record<string, unknown[]>)[
            name === "sanity" ? "result" : "items"
          ][0]
    assert.deepEqual(data.original, expected)
    assert.equal(data.provider, name)
    assert.equal(data.remoteId, id)
    assert.ok(
      fact.value.provenance.some(
        (p) =>
          p.source === "sources/" + name + "/snapshot.json" &&
          /^[a-f0-9]{64}$/.test(p.revision ?? ""),
      ),
    )
  }
  assert.equal((await buildSite(root)).inventoryRevision, result.inventoryRevision)
  declarations.sources.notion.request.version = "2022-06-28"
  await writeFile(join(root, "docs.sources.json"), JSON.stringify(declarations))
  await assert.rejects(buildSite(root), { code: "DOCS_HTTP_SOURCE" })
})

test("incomplete pages, nested Notion content and unsupported rich text carry snapshot and field diagnostics", async () => {
  const context = (raw: unknown) => ({
    scope: "docs",
    files: ["fixture"],
    glob: () => [],
    stat: async () => undefined,
    read: async () => ({ text: JSON.stringify(raw), revision: "r" }),
  })
  const notion = JSON.parse(await fixture("notion-2")) as {
    results: { has_children?: boolean }[]
  }
  notion.results[0].has_children = true
  await assert.rejects(
    async () =>
      notionBlocks({ file: "fixture", id: "notes", title: "Notes" }).load(context(notion)),
    { code: "DOCS_CMS_SOURCE", location: { source: "fixture", field: "results[0]" } },
  )
  const sanity = JSON.parse(await fixture("sanity")) as { result: { body: { _type: string }[] }[] }
  sanity.result[0].body[0]._type = "image"
  await assert.rejects(async () => sanityDocuments({ file: "fixture" }).load(context(sanity)), {
    code: "DOCS_CMS_SOURCE",
    location: { source: "fixture", field: "result[0].body[0]" },
  })
  const contentful = JSON.parse(await fixture("contentful")) as { total: number }
  contentful.total = 99
  await assert.rejects(
    async () => contentfulEntries({ file: "fixture" }).load(context(contentful)),
    {
      code: "DOCS_CMS_SOURCE",
      location: { source: "fixture", field: "$" },
    },
  )
})

test("captured CMS bodies publish natively from sources, collections and Views, with fact-only records and cache invalidation", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/cms-documents-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const notion = JSON.parse(await fixture("notion-2")) as Record<string, unknown>
  const sanity = JSON.parse(await fixture("sanity")) as { result: Record<string, unknown>[] }
  const contentful = JSON.parse(await fixture("contentful")) as Record<string, unknown>
  const first = sanity.result[0] as { body: { children: { text: string }[] }[] }
  sanity.result.push(
    { ...structuredClone(first), _id: "backup", title: "Backup relay" },
    { _id: "pending", _rev: "draft", title: "Scheduled" },
  )
  await Promise.all(
    [
      ["notion", notion],
      ["sanity", sanity],
      ["contentful", contentful],
    ].map(([name, data]) => writeFile(join(root, name + ".json"), JSON.stringify(data))),
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `
import {defineCollection,defineSourceView} from "@docs-sdk-dev/core/authoring"
import {cmsTemplate,notionBlocks,sanityDocuments,contentfulEntries} from "@docs-sdk-dev/core/sources"
const articles = sanityDocuments({file:"sanity.json"})
const support = contentfulEntries({file:"contentful.json"})
const explicit = defineCollection({id:"generated", from:contentfulEntries({file:"contentful.json"}), template:cmsTemplate()})
export default {
  sources:[notionBlocks({file:"notion.json",id:"handoff",title:"Handoff"})],
  collections:[defineCollection({id:"articles",from:articles}),
    defineCollection({id:"inventory",from:sanityDocuments({file:"sanity.json",output:"facts"})}), explicit],
  views:[defineSourceView({id:"support",from:support}),defineSourceView({id:"templated",from:explicit})],
}`,
  )
  const { createPageAssemblyCache } = await import("../packages/node/src/project.ts")
  const cache = createPageAssemblyCache()
  async function publish(reuse = true) {
    const result = await buildSite(root, undefined, reuse ? cache : undefined)
    const reader = await openPinnedReader(result.inventoryRevision, {
      sha256: digest,
      readBytes: (path) => readFile(join(root, result.directory, path)),
    })
    return {
      reader: reader.reader,
      manifest: reader.manifest,
      facts: createSemanticLoader(reader.manifest.semantic!, reader.readText),
      revision: result.inventoryRevision,
    }
  }
  const cold = await publish()
  assert.deepEqual(cold.manifest.documents.map((doc) => doc.route).sort(), [
    "/articles/backup/",
    "/articles/relay/",
    "/contentful/cutover/",
    "/generated/cutover/",
    "/notion/handoff/",
  ])
  for (const [scope, id, text, file] of [
    ["articles", "relay", "Review the queue.", "sanity.json"],
    ["articles", "backup", "Review the queue.", "sanity.json"],
    ["contentful", "cutover", "Finish the cutover.", "contentful.json"],
    ["notion", "handoff", "Record the incoming shift.", "notion.json"],
  ] as const) {
    const page = await cold.reader.read({ scope, id })
    assert.ok(page?.markdown.includes(text))
    const edges = await cold.facts.relations("section:" + scope + "/" + id + "#body", {
      type: "derivedFrom",
    })
    assert.ok(edges.some((edge) => edge.target === "cms:" + scope + "/" + id))
    const fragment = await cold.facts.relations("fragment:" + scope + "/" + id, {
      type: "derivedFrom",
    })
    assert.ok(fragment.some((edge) => edge.target === "cms:" + scope + "/" + id))
    const fact = await cold.facts.resolve("cms:" + scope + "/" + id, {})
    assert.ok(
      fact.status === "exact" &&
        fact.value.provenance.some(
          (p) =>
            p.source === file &&
            p.revision ===
              digest(
                Buffer.from(
                  JSON.stringify(
                    file === "sanity.json"
                      ? sanity
                      : file === "contentful.json"
                        ? contentful
                        : notion,
                  ),
                ),
              ),
        ),
    )
  }
  assert.equal((await cold.facts.resolve("cms:inventory/relay", {})).status, "exact")
  assert.equal((await cold.facts.resolve("cms:articles/pending", {})).status, "exact")
  assert.equal(
    cold.reader.navigation({ scope: "contentful", id: "cutover", dimensions: {} }, "support")
      ?.current?.route,
    "/contentful/cutover/",
  )
  assert.equal(
    cold.manifest.documents.find((doc) => doc.identity.scope === "generated")?.mode,
    "template",
  )
  assert.equal((await publish()).revision, cold.revision)
  const warm = cache.sources!.stats()
  assert.ok(warm.hits > 0)
  first.body[0].children[0].text = "Inspect the new queue."
  await writeFile(join(root, "sanity.json"), JSON.stringify(sanity))
  const changed = await publish()
  assert.ok(
    (await changed.reader.read({ scope: "articles", id: "relay" }))?.markdown.includes(
      "Inspect the new queue.",
    ),
  )
  assert.ok(
    (await changed.reader.read({ scope: "articles", id: "backup" }))?.markdown.includes(
      "Review the queue.",
    ),
  )
  assert.ok(cache.sources!.stats().loads > warm.loads)
  assert.equal((await publish(false)).revision, changed.revision)
})

test("with a pinned producer revision only the changed CMS recording is extracted again", async () => {
  const { sourceSession } = await import("../packages/node/src/source-session.ts")
  const { createSourceCache } = await import("../packages/node/src/source-cache.ts")
  const cache = createSourceCache()
  const snapshots = new Map([
    ["notion.json", await fixture("notion-2")],
    ["sanity.json", await fixture("sanity")],
  ])
  async function select() {
    const groups = [
      { id: "notes", from: notionBlocks({ file: "notion.json", id: "notes", title: "Notes" }) },
      { id: "articles", from: sanityDocuments({ file: "sanity.json" }) },
    ]
    const transaction = cache.begin()
    const session = sourceSession(
      async (path) => {
        const text = snapshots.get(path)!
        return { text, revision: digest(Buffer.from(text)) }
      },
      [...snapshots.keys()],
      undefined,
      groups,
      true,
      { cache: transaction, hostRevision: "pinned" },
    )
    await session.collect(groups)
    await transaction.commit()
  }
  await select()
  await select()
  assert.deepEqual(cache.stats(), { loads: 2, hits: 2 })
  snapshots.set("sanity.json", snapshots.get("sanity.json") + "\n")
  await select()
  assert.deepEqual(cache.stats(), { loads: 3, hits: 3 })
})
