import { createServer } from "node:http"
import { once } from "node:events"
import { test } from "node:test"
import assert from "node:assert/strict"
import { searchFields } from "@docs-sdk-dev/web/search-contract"
import { buildStaticIndex } from "@zbsearch/static"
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

test("site search narrows results by section and tags read from the index manifest", async (t) => {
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
      record("guide", "a", ["agents"]),
      record("guide/advanced", "b"),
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
  // Labels equal to the scope's default are not stored.
  assert.deepEqual(JSON.parse(new TextDecoder().decode(tagged.get("manifest.json"))).docsFilters, {
    sections: ["guide", "reference"],
    labels: { guide: "Guides" },
    tags: ["agents", "api"],
  })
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
  // A one-section site without tags stores nothing extra.
  assert.equal(
    JSON.parse(new TextDecoder().decode(plain.get("manifest.json"))).docsFilters,
    undefined,
  )
  assert.deepEqual(await searchFilters(`${base}/plain/`), { sections: [], tags: [] })
})
