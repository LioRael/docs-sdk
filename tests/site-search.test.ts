import { createServer } from "node:http"
import { once } from "node:events"
import { test } from "node:test"
import assert from "node:assert/strict"
import { searchFields } from "@docs-sdk-dev/web/search-contract"
import {
  buildStaticIndex,
  createStaticSearchClient,
  decodeFragment,
  fragmentFile,
  type CompactNode,
  type StaticManifest,
} from "@zbsearch/static"
import { search } from "../packages/site/assets/search-index.ts"

test("site search backfills filtered locale results and keeps each index separate", async (t) => {
  const entry = (locale: string, index: number) => ({
    title: "installation",
    route: `/${locale}/${index}/`,
    snippet: "",
    context: { locale },
  })
  const schema = Object.fromEntries(searchFields.map((field) => [field, "string" as const]))
  const first = await buildStaticIndex({
    schema,
    records: [
      ...Array.from({ length: 9 }, (_, i) => entry("fr", i)),
      ...Array.from({ length: 10 }, (_, i) => entry("en", i)),
    ],
  })
  const second = await buildStaticIndex({
    schema,
    records: [entry("en", 99)],
  })
  const server = createServer((req, res) => {
    const [index, ...path] = req.url!.slice(1).split("/")
    const bytes = (index === "first" ? first : second).files.get(path.join("/"))
    res.writeHead(bytes ? 200 : 404).end(bytes)
  })
  server.listen(0, "127.0.0.1")
  t.after(() => server.close())
  await once(server, "listening")
  const address = server.address()
  assert(address && typeof address !== "string")
  const base = `http://127.0.0.1:${address.port}`
  const results = await search("installation", { locale: "en" }, `${base}/first/`)
  assert.deepEqual(
    results.map((hit) => hit.route),
    Array.from({ length: 8 }, (_, i) => `/en/${i}/`),
  )
  assert.deepEqual(
    (await search("installation", { locale: "en" }, `${base}/second/`)).map((hit) => hit.route),
    ["/en/99/"],
  )
})

test("site search narrows results by document scope, product section, and tags", async (t) => {
  const { searchFiles } = await import("@docs-sdk-dev/site/adapter")
  const { searchFilters } = await import("../packages/site/assets/search-index.ts")
  const record = (scope: string, id: string, tags?: string[]) => ({
    section: `section:${scope}/${id}#body`,
    document: `document:${scope}/${id}`,
    route: `/${scope}/${id}/#body`,
    title: `Caching ${id}`,
    context: {},
    sources: [],
    snippet: "",
    text: "caching",
    ...(tags ? { tags } : {}),
  })
  const tagged = await searchFiles(
    [
      {
        ...record("guide", "a", ["agents"]),
        products: ["framework"],
        productSections: ["components"],
      },
      { ...record("guide/advanced", "b"), products: ["framework"], productSections: ["guides"] },
      record("reference", "c", ["agents", "api"]),
      record("reference", "d", ["api"]),
    ],
    { labels: { guide: "Guides", reference: "Reference" } },
  )
  const plain = await searchFiles([record("guide", "a"), record("guide", "b")])
  const server = createServer((req, res) => {
    const [index, ...path] = req.url!.slice(1).split("/")
    const bytes = (index === "tagged" ? tagged : plain).get(path.join("/"))
    res.writeHead(bytes ? 200 : 404).end(bytes)
  })
  server.listen(0, "127.0.0.1")
  t.after(() => server.close())
  await once(server, "listening")
  const address = server.address()
  assert(address && typeof address !== "string")
  const base = `http://127.0.0.1:${address.port}`
  assert.deepEqual(await searchFilters(`${base}/tagged/`), {
    sections: [
      { value: "guide", label: "Guides" },
      { value: "reference", label: "Reference" },
    ],
    tags: ["agents", "api"],
  })
  const routes = async (filter: Parameters<typeof search>[3]) =>
    (await search("caching", {}, `${base}/tagged/`, filter)).map((hit) => hit.route).sort()
  assert.deepEqual(await routes({}), [
    "/guide/a/#body",
    "/guide/advanced/b/#body",
    "/reference/c/#body",
    "/reference/d/#body",
  ])
  assert.deepEqual(
    await routes({ section: "guide" }),
    ["/guide/a/#body", "/guide/advanced/b/#body"],
    "a section includes its nested scopes",
  )
  assert.deepEqual(await routes({ product: "framework", productSection: "components" }), [
    "/guide/a/#body",
  ])
  assert.deepEqual(await routes({ tags: ["agents"] }), ["/guide/a/#body", "/reference/c/#body"])
  assert.deepEqual(
    await routes({ tags: ["agents", "api"] }),
    ["/guide/a/#body", "/reference/c/#body", "/reference/d/#body"],
    "any chosen tag",
  )
  assert.deepEqual(await routes({ section: "reference", tags: ["agents"] }), ["/reference/c/#body"])
  assert.equal(
    (await routes({ section: "missing", tags: ["unknown"] })).length,
    4,
    "filters the index does not offer do not apply",
  )
  assert.deepEqual(await searchFilters(`${base}/plain/`), { sections: [], tags: [] })
})

test("a compact Site dictionary keeps prefix and exact results after ordering its edges", async () => {
  const { searchFiles } = await import("@docs-sdk-dev/site/adapter")
  const records = ["zoom setup", "pin selection", "pin storage", "private settings"].map(
    (title, index) => ({
      section: "section:guide/" + index + "#body",
      document: "document:guide/" + index,
      route: "/guide/" + index + "/#body",
      title,
      context: {},
      sources: [],
      snippet: "",
      text: title,
    }),
  )
  const packed = await searchFiles(records)
  const { files: original } = await buildStaticIndex({
    schema: Object.fromEntries(searchFields.map((field) => [field, "string" as const])),
    records: records.map(({ title, text, route, document, context, snippet }) => ({
      title,
      text,
      route,
      document,
      context,
      snippet,
      subheadingText: "",
    })),
  })
  const dictionary = JSON.parse(new TextDecoder().decode(packed.get("dictionary.json"))) as {
    props: Record<string, CompactNode>
  }
  assert.deepEqual(
    dictionary.props.title![2].map(([label]) => label),
    ["p", "s", "zoom"],
  )
  const clients = [original, packed].map((files) =>
    createStaticSearchClient({ fetchBytes: async (path) => files.get(path)! }),
  )
  for (const query of [
    { term: "pi" },
    { term: "pin", exact: true },
    { term: "prvate", tolerance: 1 },
  ]) {
    const [before, after] = await Promise.all(clients.map((client) => client.search(query)))
    assert.deepEqual(
      after?.hits,
      before?.hits.map(({ document, ...hit }) => {
        const {
          text: _text,
          subheadingText: _subheadings,
          ...stored
        } = document as Record<string, unknown>
        return { ...hit, document: stored }
      }),
    )
  }
})

test("stored search payload omits index text without removing body matches", async () => {
  const { searchFiles } = await import("@docs-sdk-dev/site/adapter")
  const record = {
    section: "section:guide/a#body",
    document: "document:guide/a",
    route: "/guide/a/#body",
    title: "Guide",
    snippet: "One result",
    description: "A description",
    context: { locale: "zh-CN" },
    sources: [],
    text: "exclusivebodykeyword 维度选择器",
  }
  const files = await searchFiles([record])
  assert.deepEqual(files, await searchFiles([record]))
  const decode = (target: typeof files, path: string): unknown => {
    const bytes = target.get(path)
    assert(bytes)
    return JSON.parse(Buffer.from(bytes).toString("utf8")) as unknown
  }
  const manifest = (target: typeof files) =>
    decode(target, "manifest.json") as Pick<StaticManifest, "buildId" | "dictionary">
  const { buildId, dictionary } = manifest(files)
  assert.equal((decode(files, dictionary.file) as { buildId?: string }).buildId, buildId)
  assert.equal(files.get(dictionary.file)?.byteLength, dictionary.bytes)
  const fragment = fragmentFile(0, buildId)
  const [stored] = Object.values(decodeFragment(files.get(fragment)!))
  assert.deepEqual(stored, {
    id: "1",
    title: record.title,
    document: record.document,
    route: record.route,
    snippet: record.snippet,
    context: record.context,
  })
  const client = createStaticSearchClient({ fetchBytes: async (path) => files.get(path)! })
  const found = await client.search({ term: "exclusivebodykeyword", properties: [...searchFields] })
  assert.equal(found.hits[0]?.document.route, record.route)
  const changed = await searchFiles([{ ...record, snippet: "Updated result" }])
  assert.notEqual(manifest(changed).buildId, buildId)
  assert.equal(changed.has(fragment), false)
  assert.deepEqual(await searchFiles([]), await searchFiles([]))
})
