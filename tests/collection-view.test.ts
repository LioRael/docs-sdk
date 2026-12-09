import assert from "node:assert/strict"
import test from "node:test"
import {
  diffCollectionViews,
  queryCollection,
  resolveQueryView,
  type CollectionRecord,
} from "@docs-sdk-dev/reader/collection"
import { blogArchive } from "../examples/blog/src/archive.ts"

const record = (
  id: string,
  value: number,
  context?: Record<string, string>,
): CollectionRecord<number> => ({
  id,
  value,
  context,
  revision: String(value),
  provenance: [{ source: id + ".json" }],
})

test("a query resolves before filtering, sorts ties by identity and groups the requested page", () => {
  const rows = [
    record("b", 1),
    record("a", 1),
    record("b", 3, { locale: "zh" }),
    record("z", 0, { locale: "en" }),
    record("c", 1),
  ]
  const options = {
    context: { locale: "zh" },
    filter: (n: number) => n < 3,
    compare: (a: number, b: number) => a - b,
    groupBy: () => "__proto__",
    offset: 1,
    limit: 1,
  }
  const result = queryCollection(rows, options)
  assert.equal(result.total, 2)
  assert.deepEqual(
    result.items.map((item) => [item.variant, item.provenance[0]?.source]),
    [["c", "c.json"]],
  )
  assert.deepEqual(result.groups, [{ key: "__proto__", items: result.items }])
  assert.deepEqual(queryCollection(rows.reverse(), options), result)
  assert.deepEqual(queryCollection(rows, { limit: 0 }).items, [])
  assert.throws(() => queryCollection([record("x", 1), record("x", 2)]), /Ambiguous/)
  assert.throws(() => queryCollection(rows, { offset: -1 }), /non-negative/)
})

test("host access projects the selected edition before filtering and pagination", () => {
  const rows = [
    record("protected", 1),
    record("protected", 2, { locale: "zh" }),
    record("projected", 3),
    record("visible", 4),
  ]
  const visited: number[] = []
  const selection = queryCollection(
    rows,
    {
      context: { locale: "zh" },
      filter(value) {
        visited.push(value)
        return value > 1
      },
      limit: 1,
    },
    {
      project(row) {
        if (row.value === 2) return undefined
        return { value: row.value === 3 ? 0 : row.value }
      },
    },
  )
  assert.deepEqual(visited, [0, 4])
  assert.equal(selection.total, 1)
  assert.deepEqual(
    selection.items.map(({ id }) => id),
    ["visible"],
  )
})

test("Markdown posts produce article HTML and a chronological grouped archive from the same records", async () => {
  const { articles, archive } = await blogArchive()
  assert.deepEqual(archive, [
    { category: "Garden", posts: ["First harvest", "Seedlings & shade"] },
    { category: "Notes", posts: ["Opening the field notebook"] },
  ])
  assert.match(articles[0]!.html, /three pounds/)
  assert.equal(articles[0]!.provenance[0]?.source, "posts/harvest.md")
  assert.equal(
    articles.some((item) => item.id === "winter"),
    false,
  )
})

test("a newly qualifying row can displace a page member that still exists in the collection", async () => {
  const { diffCollectionViews } = await import("@docs-sdk-dev/reader/collection")
  const rows = [record("a", 1), record("b", 2), record("c", 3)]
  const page = (items: typeof rows) =>
    queryCollection(items, { limit: 2, compare: (a, b) => a - b })
  const before = page(rows)
  const after = page([...rows, record("new", 0)])
  assert.deepEqual(diffCollectionViews(before, after), {
    added: ["new"],
    removed: ["b"],
    updated: [],
    moved: ["a"],
    totalChange: 1,
  })
})

test("multi-valued groups preserve page order and diff membership independently of label order", () => {
  const rows = [record("a", 1), record("b", 2), record("c", 3)]
  const page = (labels: string[]) =>
    queryCollection(rows, {
      groupBy: (value) => (value === 1 ? labels : value === 2 ? "shared" : []),
    })
  const before = page(["first", "shared", "first"])
  assert.deepEqual(
    before.groups.map(({ key, items }) => [key, items.map((item) => item.id)]),
    [
      ["first", ["a"]],
      ["shared", ["a", "b"]],
    ],
  )
  assert.equal(before.total, 3)
  assert.deepEqual(diffCollectionViews(before, page(["shared", "first"])).moved, [])
  assert.deepEqual(diffCollectionViews(before, page(["replacement", "shared"])).moved, ["a"])
  assert.deepEqual(diffCollectionViews(before, page([])).moved, ["a"])
})

test("one query can supply two placements with different links and the same source receipts", () => {
  const entries = [record("new", 9), record("old", 1)]
  const place = (route: string) =>
    resolveQueryView<number>(
      {
        id: route,
        route,
        query: { filter: (n) => n > 1 },
        link: (row) => ({ href: route + row.id, title: String(row.value) }),
      },
      entries,
    )
  const site = place("/news/"),
    app = place("/help/")
  assert.deepEqual(site.selection, app.selection)
  assert.deepEqual(site.selection.items[0]?.provenance, [{ source: "new.json" }])
  assert.equal(app.navigation[0]?.href, "/help/new")
  assert.notDeepEqual(site.content, app.content)
})

test("Reader and Site share typed view fields, tie breaking and membership changes", async () => {
  const { defineQueryView } = await import("@docs-sdk-dev/reader/collection")
  type Component = { name: string; deprecated: boolean; groups: string[] }
  const archive = defineQueryView<Component>({
    id: "deprecated",
    from: "components",
    where: { deprecated: true },
    sortBy: "name",
    groupBy: "groups",
    link: (item) => ({ href: "/components/" + item.id, title: item.value.name }),
  })
  const row = (id: string, name: string, deprecated: boolean) => ({
    id,
    revision: name,
    value: { name, deprecated, groups: ["components"] },
    provenance: [{ source: id + ".ts" }],
  })
  const sources = new Map([
    ["components", [row("b", "Alias", true), row("c", "Current", false), row("a", "Alias", true)]],
  ])
  const before = archive.resolve(sources)
  assert.deepEqual(
    before.navigation.map((item) => item.id),
    ["a", "b"],
  )
  assert.deepEqual(before.selection.groups[0]?.items[0]?.provenance, [{ source: "a.ts" }])
  sources.set("components", [row("c", "Current", true), row("b", "Alias", true)])
  const after = archive.resolve(sources)
  const diff = diffCollectionViews(before.selection, after.selection)
  assert.deepEqual([diff.added, diff.removed], [["c"], ["a"]])
  assert.deepEqual(
    archive.resolve(sources, { offset: 1, limit: 1 }).navigation.map((item) => item.id),
    ["c"],
  )
  assert.throws(() => archive.resolve(new Map()), { code: "DOCS_QUERY_SOURCE" })
})
