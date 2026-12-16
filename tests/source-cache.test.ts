import assert from "node:assert/strict"
import test from "node:test"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createPageAssemblyCache } from "../packages/node/src/page-assembly-cache.ts"
import { defineSource } from "@docs-sdk-dev/core/sources"
import { createSourceCache } from "../packages/node/src/source-cache.ts"
import { sourceSession } from "../packages/node/src/source-session.ts"

test("source reuse revalidates observed inputs, scope, permissions, versions and configuration", async () => {
  const cache = createSourceCache()
  let count = 0,
    permission = "public",
    version = "1",
    hostRevision = "config1"
  const inputs = new Map([
      ["data.txt", "one"],
      ["a.md", "a"],
    ]),
    declarations = new Map<string, string>()
  const adapter = () =>
    defineSource({
      id: "test",
      cache: { version, permissions: permission, inputs: "context" },
      async discover(ctx) {
        count++
        const text = (await ctx.read("data.txt")).text
        const optional = await ctx.stat("extra.txt")
        const dep = ctx.readDeclaration?.("/dep.d.ts")
        const members = ctx.glob("*.md", { exclude: ["ignore.md"] })
        return [{ id: "record", source: "data.txt", text, optional, dep, members }]
      },
      extract: (seed) => seed,
    })
  const run = async (source = adapter(), scope = "scope") => {
    const transaction = cache.begin(),
      group = { id: scope, from: source }
    const read = async (path: string) => {
      const text = inputs.get(path)!
      return { text, revision: text, bytes: () => new TextEncoder().encode(text) }
    }
    const session = sourceSession(
      read,
      [...inputs.keys()],
      (path) => {
        const text = declarations.get(path)
        return text === undefined ? undefined : { text, revision: text }
      },
      [group],
      true,
      { cache: transaction, hostRevision },
    )
    const result = await session.select(group)
    await transaction.commit()
    return { result, receipt: session.receipts[0]! }
  }
  const cold = await run()
  inputs.set("ignore.md", "invisible")
  assert.deepEqual(await run(), cold)
  assert.equal(count, 1)
  inputs.set("data.txt", "two")
  await run()
  inputs.set("extra.txt", "now present")
  await run()
  declarations.set("/dep.d.ts", "v1")
  await run()
  declarations.set("/dep.d.ts", "v2")
  await run()
  inputs.set("b.md", "b")
  await run()
  permission = "editor"
  await run()
  version = "2"
  await run()
  hostRevision = "config2"
  await run()
  await run(adapter(), "other")
  assert.equal(count, 10)
  const uncached = defineSource({ sourceId: "uncached", load: adapter().load })
  await run(uncached)
  await run(uncached)
  assert.equal(count, 12)
})

test("failed, abandoned and overlapping captures never replace a successful newer source generation", async () => {
  const cache = createSourceCache()
  let value = "old",
    loads = 0
  const source = defineSource({
    id: "generations",
    cache: { version: "1", inputs: "context" },
    discover: async (ctx) => {
      loads++
      const { text } = await ctx.read("v")
      if (text === "fail") throw new Error("failed read")
      return [{ id: "x", source: "v", text }]
    },
    extract: (seed) => seed.text,
  })
  const group = { id: "group", from: source }
  const stage = () => {
    const current = value,
      transaction = cache.begin()
    const session = sourceSession(
      async () => ({ text: current, revision: current }),
      ["v"],
      undefined,
      [group],
      false,
      { cache: transaction, hostRevision: "host" },
    )
    return { transaction, result: session.select(group) }
  }
  const a = stage()
  await a.result
  value = "new"
  const b = stage()
  await b.result
  await b.transaction.commit()
  await a.transaction.commit()
  await stage().result
  assert.equal(loads, 2)
  value = "fail"
  await assert.rejects(stage().result, /failed read/)
  value = "cancelled"
  await stage().result
  value = "new"
  const retry = stage()
  await retry.result
  await retry.transaction.commit()
  assert.equal(loads, 4)
})

test("actual dev builds observe changes to installed declarations outside the captured project", async (t) => {
  const { mkdir, mkdtemp, readFile, rm, symlink, writeFile } = await import("node:fs/promises")
  const { resolve, join } = await import("node:path")
  const { buildSite } = await import("../packages/cli/src/operations.ts")
  const { createPageAssemblyCache } = await import("../packages/node/src/project.ts")
  await mkdir(".docs-sdk", { recursive: true })
  const temp = await mkdtemp(resolve(".docs-sdk/external-source-"))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const root = join(temp, "consumer"),
    pkg = join(temp, "workspace")
  await mkdir(join(root, "node_modules"), { recursive: true })
  await mkdir(pkg)
  await symlink(pkg, join(root, "node_modules/widget-export"), "dir")
  await writeFile(
    join(pkg, "package.json"),
    JSON.stringify({ name: "widget-export", version: "1.0.0", types: "index.d.ts" }),
  )
  const declaration = (name: string) =>
    writeFile(
      join(pkg, "index.d.ts"),
      "export interface Props { " +
        name +
        ": string }; export declare function Badge(props: Props): any",
    )
  await declaration("label")
  await writeFile(
    join(root, "docs.config.ts"),
    `import { source } from "@docs-sdk-dev/core"
import { components, componentTemplate } from "@docs-sdk-dev/typescript"
export default { publication: { targets: ["markdown"] }, collections: [{ id: "widgets",
  from: components({ entry: source.package("widget-export", { version: "1.0.0", export: "Badge" }) }), template: componentTemplate() }] }`,
  )
  const cache = createPageAssemblyCache()
  const run = () => buildSite(root, undefined, cache)
  const first = await run()
  assert.equal((await run()).inventoryRevision, first.inventoryRevision)
  assert.deepEqual(cache.sources!.stats(), { hits: 1, loads: 1 })
  await declaration("caption")
  const changed = await run()
  assert.equal(changed.snapshotRevision, first.snapshotRevision)
  assert.notEqual(changed.inventoryRevision, first.inventoryRevision)
  const directory = join(root, changed.directory)
  const manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8")) as {
    documents: { markdown: string }[]
  }
  assert.match(await readFile(join(directory, manifest.documents[0].markdown), "utf8"), /caption/)
  assert.deepEqual(cache.sources!.stats(), { hits: 1, loads: 2 })
})

test("caught missing reads and file inventories invalidate results, and callbacks keep configured sources uncached", async () => {
  const { DocsError, schema } = await import("@docs-sdk-dev/core")
  const cache = createSourceCache(),
    inputs = new Map<string, string>()
  let calls = 0
  const source = defineSource({
    id: "conditional",
    cache: { version: "1", inputs: "context" },
    options: schema.object({}),
    async load(_, ctx) {
      calls++
      const value = await ctx.read("optional.txt").then(
        (file) => file.text,
        () => "missing",
      )
      return { records: [{ id: "result", data: { value, members: [...ctx.files] } }] }
    },
  })
  const run = async (instance: ReturnType<typeof source>) => {
    const transaction = cache.begin(),
      group = { id: "test", from: instance }
    const session = sourceSession(
      async (path) => {
        const text = inputs.get(path)
        if (text === undefined) throw new DocsError("DOCS_SOURCE_MISSING", "missing")
        return { text, revision: text }
      },
      [...inputs.keys()],
      undefined,
      [group],
      false,
      { cache: transaction, hostRevision: "1" },
    )
    const records = await session.select(group)
    await transaction.commit()
    return records
  }
  await run(source({}))
  await run(source({}))
  assert.equal(calls, 1)
  inputs.set("optional.txt", "present")
  await run(source({}))
  inputs.set("other.md", "unread")
  await run(source({}))
  assert.equal(calls, 3)
  const dynamic = Object.assign(source({}), {
    cache: { inputs: "context" as const, version: "1", options: { classify: () => true } },
  })
  await run(dynamic)
  await run(dynamic)
  assert.equal(calls, 5)
})

test("same file bytes under a different Git pin refresh source provenance", async () => {
  const cache = createSourceCache()
  const source = defineSource({
    id: "mounted",
    cache: { version: "1", inputs: "context" },
    async discover(ctx) {
      return [{ id: "record", source: "doc.md", git: (await ctx.read("doc.md")).git }]
    },
    extract: (row) => row.git?.commit,
  })
  const group = { id: "guide", from: source }
  for (const commit of ["a".repeat(40), "b".repeat(40)]) {
    const transaction = cache.begin()
    const session = sourceSession(
      async () => ({
        text: "same",
        revision: "same",
        git: {
          source: "handbook",
          commit,
          path: "doc.md",
          ownership: "upstream",
        },
      }),
      ["doc.md"],
      undefined,
      [group],
      false,
      { cache: transaction, hostRevision: "host" },
    )
    const [record] = await session.select(group)
    assert.equal(record?.data, commit)
    await transaction.commit()
  }
  assert.deepEqual(cache.stats(), { hits: 0, loads: 2 })
})

test("a fact Source and two native placements share one capture, provider extraction and warm cache", async () => {
  const cache = createSourceCache()
  let reads = 0,
    extractions = 0,
    projections = 0
  const upstream = defineSource({
    sourceId: "upstream",
    cache: { version: "1", inputs: "context" },
    async load({ read }) {
      extractions++
      const file = await read("data.txt")
      return {
        facts: [
          {
            id: "symbol:sdk/test",
            type: "symbol",
            data: file.text,
            provenance: [{ source: "data.txt", revision: file.revision }],
          },
        ],
      }
    },
  })
  const consumer = defineSource({
    id: "placement",
    async discover(ctx) {
      projections++
      const own = await ctx.read("data.txt")
      const { facts } = await ctx.readSource!(upstream)
      assert.equal(facts?.[0]?.data, own.text)
      return [{ id: "article", source: "data.txt", text: own.text }]
    },
    extract: (item) => item.text,
  })
  const groups = ["one", "two"].map((id) => ({ id, from: consumer }))
  for (const version of ["a", "a", "b"]) {
    const read = async () => {
      reads++
      return { text: version, revision: version }
    }
    const transaction = cache.begin()
    const session = sourceSession(read, ["data.txt"], undefined, groups, true, {
      cache: transaction,
      hostRevision: "host",
    })
    const { receipts } = await session.publish([{ id: "upstream", from: upstream }])
    const [one, two] = await Promise.all(groups.map((group) => session.select(group)))
    assert.equal(one![0]!.data, version)
    assert.equal(two![0]!.data, version)
    assert.deepEqual(receipts[0]!.reads, [{ path: "data.txt", revision: version }])
    const placement = session.receipts.find(({ adapter }) => adapter === "placement")!
    assert.equal(placement.upstream?.[0]?.source, "upstream")
    assert.deepEqual(placement.consumers, ["one", "two"])
    await transaction.commit()
  }
  assert.deepEqual(
    { reads, extractions, projections },
    { reads: 3, extractions: 2, projections: 3 },
  )
})

test("installed declaration extraction survives a project data edit and follows resolution changes", async () => {
  const cache = createSourceCache()
  const files = new Map([["/fallback.d.ts", "fallback"]])
  let extractions = 0
  const source = defineSource({
    sourceId: "declaration-fixture",
    async load(context) {
      const captured = await context.memoizeDeclarations!("declarations-v1", (read) => {
        extractions++
        return { value: (read("/preferred.d.ts") ?? read("/fallback.d.ts"))!.text }
      })
      const { text } = await context.read("copy.json")
      return { records: [{ id: "one", title: "One", data: { ...captured, text } }] }
    },
  })
  async function build(copy: string, commit = true, declarationScope = "project") {
    const group = { id: "group", from: source }
    const transaction = cache.begin()
    const session = sourceSession(
      async () => ({ text: copy, revision: copy }),
      ["copy.json"],
      (path) => {
        const text = files.get(path)
        return text === undefined ? undefined : { text, revision: text }
      },
      [group],
      true,
      { cache: transaction, hostRevision: copy, declarationScope },
    )
    const result = await session.select(group)
    if (commit) await transaction.commit()
    const data: unknown = result[0]!.data
    return data
  }
  assert.deepEqual(await build("first"), { value: "fallback", text: "first" })
  assert.deepEqual(await build("second"), { value: "fallback", text: "second" })
  assert.equal(extractions, 1)
  files.set("/preferred.d.ts", "preferred")
  assert.deepEqual(await build("third", false), { value: "preferred", text: "third" })
  assert.deepEqual(await build("fourth"), { value: "preferred", text: "fourth" })
  assert.equal(extractions, 3)
  files.set("/preferred.d.ts", "updated")
  assert.deepEqual(await build("fifth"), { value: "updated", text: "fifth" })
  assert.deepEqual(await build("sixth", true, "different project"), {
    value: "updated",
    text: "sixth",
  })
  assert.equal(extractions, 5)
})

test("dev restarts reuse committed declarations and recheck missing and changed inputs", async (t) => {
  const declarationRoot = await mkdtemp(join(tmpdir(), "docs-declarations-"))
  t.after(() => rm(declarationRoot, { recursive: true, force: true }))
  const files = new Map([["fallback.d.ts", "fallback"]])
  let extractions = 0
  async function restart(version = "1", commit = true): Promise<unknown> {
    const cache = createPageAssemblyCache({ declarationRoot }).sources!.begin()
    const from = defineSource({
      cache: { inputs: "context", version },
      async load(context) {
        const data = await context.memoizeDeclarations!("types", (read) => {
          extractions++
          return (read("preferred.d.ts") ?? read("fallback.d.ts"))!.text
        })
        return { records: [{ id: "one", title: "One", data }] }
      },
    })
    const group = { id: "group", from }
    const session = sourceSession(
      async () => {
        throw Error("Unexpected read")
      },
      [],
      (path) => {
        const text = files.get(path)
        return text === undefined ? undefined : { text, revision: text }
      },
      [group],
      true,
      { cache, hostRevision: "host" },
    )
    const records = await session.select(group)
    if (commit) await cache.commit()
    return records[0]!.data
  }
  assert.equal(await restart(), "fallback")
  assert.equal(await restart(), "fallback")
  assert.equal(extractions, 1)
  files.set("preferred.d.ts", "preferred")
  assert.equal(await restart("1", false), "preferred")
  assert.equal(await restart(), "preferred")
  assert.equal(extractions, 3)
  files.set("preferred.d.ts", "updated")
  assert.equal(await restart(), "updated")
  assert.equal(await restart("2"), "updated")
  assert.equal(extractions, 5)
  await writeFile(join(declarationRoot, ".docs-sdk/cache/declarations/v1.json"), "damaged")
  assert.equal(await restart("2"), "updated")
  assert.equal(extractions, 6)
})
