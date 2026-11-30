import { createServer } from "node:http"
import { once } from "node:events"
import { test } from "node:test"
import assert from "node:assert/strict"
import { searchFields } from "@docs-sdk-dev/solid"
import { buildStaticIndex } from "@zbsearch/static"
import { search } from "../packages/solid/assets/search-index.ts"

test("site search backfills filtered locale results and keeps each index separate", async t => {
  const entry = (locale: string, index: number) => ({
    title: "installation",
    route: `/${locale}/${index}/`,
    snippet: "",
    context: { locale },
  })
  const schema = Object.fromEntries(searchFields.map(field => [field, "string" as const]))
  const first = await buildStaticIndex({
    schema,
    records: [...Array.from({ length: 9 }, (_, i) => entry("fr", i)),
      ...Array.from({ length: 10 }, (_, i) => entry("en", i))],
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
  assert.deepEqual(results.map(hit => hit.route), Array.from({ length: 8 }, (_, i) => `/en/${i}/`))
  assert.deepEqual((await search("installation", { locale: "en" }, `${base}/second/`)).map(hit => hit.route), ["/en/99/"])
})
