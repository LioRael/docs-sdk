import assert from "node:assert/strict"
import test from "node:test"
import { queryCollection, type CollectionRecord } from "@docs-sdk-dev/core/collection"
import { blogArchive } from "../examples/blog/src/archive.ts"

const record = (id: string, value: number, context?: Record<string, string>): CollectionRecord<number> =>
  ({ id, value, context, revision: String(value), provenance: [{ source: id + ".json" }] })

test("a query resolves before filtering, sorts ties by identity and groups the requested page", () => {
  const rows = [record("b", 1), record("a", 1), record("b", 3, { locale: "zh" }), record("z", 0, { locale: "en" }), record("c", 1)]
  const options = { context: { locale: "zh" }, filter: (n: number) => n < 3, compare: (a: number, b: number) => a-b,
    groupBy: () => "__proto__", offset: 1, limit: 1 }
  const result = queryCollection(rows, options)
  assert.equal(result.total, 2)
  assert.deepEqual(result.items.map(item => [item.variant, item.provenance[0]?.source]), [["c", "c.json"]])
  assert.deepEqual(result.groups, [{ key: "__proto__", items: result.items }])
  assert.deepEqual(queryCollection(rows.reverse(), options), result)
  assert.deepEqual(queryCollection(rows, { limit: 0 }).items, [])
  assert.throws(() => queryCollection([record("x", 1), record("x", 2)]), /Ambiguous/)
  assert.throws(() => queryCollection(rows, { offset: -1 }), /non-negative/)
})

test("Markdown posts produce article HTML and a chronological grouped archive from the same records", async () => {
  const { articles, archive } = await blogArchive()
  assert.deepEqual(archive, [{ category: "Garden", posts: ["First harvest", "Seedlings & shade"] }, { category: "Notes", posts: ["Opening the field notebook"] }])
  assert.match(articles[0]!.html, /three pounds/)
  assert.equal(articles[0]!.provenance[0]?.source, "posts/harvest.md")
  assert.equal(articles.some(item => item.id === "winter"), false)
})

test("a newly qualifying row can displace a page member that still exists in the collection", async () => {
  const { diffCollectionViews } = await import("@docs-sdk-dev/core/collection")
  const rows = [record("a", 1), record("b", 2), record("c", 3)]
  const page = (items: typeof rows) => queryCollection(items, { limit: 2, compare: (a, b) => a - b })
  const before = page(rows)
  const after = page([...rows, record("new", 0)])
  assert.deepEqual(diffCollectionViews(before, after), { added: ["new"], removed: ["b"], updated: [], moved: ["a"], totalChange: 1 })
})
