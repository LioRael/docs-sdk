import { defineSource, type SourceInstance } from "@docs-sdk-dev/core/sources"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises"
import { join } from "node:path"
import type { ReadSource } from "@docs-sdk-dev/core"
import {
  createSourceCache,
  createSourceSession,
  type CachedSource,
  type SourceCacheStore,
} from "@docs-sdk-dev/node/sources"
import { capture, digest, loadProject, normalizeProject } from "../packages/node/src/project.ts"

test("independent providers share captured reads and retain their own source revisions and diagnostics", async () => {
  let reads = 0
  const provider: SourceInstance<unknown> = defineSource({
    sourceId: "one",
    implementationRevision: "r1",
    async load({ read }) {
      const [file] = await Promise.all([read("spec.json"), read("spec.json")])
      return {
        facts: [{ type: "schema", id: "schema:api", data: file.text, provenance: [] }],
        diagnostics: [
          { code: "SPEC_COVERAGE", severity: "warning", message: "Description missing." },
        ],
      }
    },
  })
  const result = await publishSources([provider, { ...provider, sourceId: "two" }], async () => ({
    text: "{}",
    revision: "r" + ++reads,
  }))
  assert.equal(reads, 1)
  assert.equal(result.facts.length, 2)
  assert.deepEqual(
    result.receipts.map((item) => [item.adapter, item.reads, item.diagnostics?.[0]?.code]),
    [
      ["one", [{ path: "spec.json", revision: "r1" }], "SPEC_COVERAGE"],
      ["two", [{ path: "spec.json", revision: "r1" }], "SPEC_COVERAGE"],
    ],
  )
  await assert.rejects(
    publishSources([provider, provider], async () => ({ text: "", revision: "r" })),
    { code: "DOCS_SOURCE_CONFLICT" },
  )
})

test("provider declarations are verified for fresh and cached results and retained in receipts", async () => {
  const cache: Map<string, CachedSource> = new Map()
  const read = async () => ({ text: "", revision: "input-r1" })
  let calls = 0
  const provider: SourceInstance<unknown> = defineSource({
    sourceId: "declared",
    implementationRevision: "v1",
    inputs: ["schema.json"],
    cache: { version: "1", inputs: "context" },
    declaration: {
      outputs: ["facts"],
      entityTypes: ["schema"],
      runtime: "node",
      credentialNames: ["SCHEMA_TOKEN"],
    },
    load() {
      calls++
      return { facts: [{ id: "schema:one", type: "schema", data: {}, provenance: [] }] }
    },
  })
  const run = (item = provider) => publishSources([item], read, undefined, { cache })
  const first = await run()
  const second = await run()
  assert.equal(calls, 1)
  assert.deepEqual(second.receipts, first.receipts)
  assert.deepEqual(second.receipts[0]?.declaration, {
    ...provider.declaration,
  })

  const [key, entry] = [...cache][0]!
  cache.set(key, {
    ...entry,
    output: {
      records: [],
      facts: [
        { ...entry.output.facts![0]!, relations: [{ target: "schema:two", type: "references" }] },
      ],
    },
  })
  await assert.rejects(run(), {
    code: "DOCS_SOURCE_DECLARATION",
    message: "Source emitted data outside its declaration.",
  })
  assert.equal(calls, 1)
  await assert.rejects(
    run({ ...provider, declaration: { outputs: ["facts"], entityTypes: ["field"] } }),
    {
      code: "DOCS_SOURCE_DECLARATION",
      message: "Source emitted data outside its declaration.",
    },
  )
  assert.equal(calls, 2)
  await assert.rejects(run({ ...provider, declaration: { outputs: ["facts", "facts"] } }), {
    code: "DOCS_SOURCE_DECLARATION",
  })
  assert.equal(calls, 3)
})

test("project providers read captured and candidate bytes, with located error diagnostics before publication", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/providers-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  const file = "spec.json"
  await writeFile(join(root, file), "original")
  await writeFile(
    join(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"

    export const collections = () => ({})
    export const sources = [defineSource({ sourceId: "demo", implementationRevision: "1", async load({ read }) {
      const file = await read("spec.json")
      return { facts: [{ id: "api:x", type: "api", data: file.text, provenance: [] }],
        diagnostics: file.text === "bad" ? [{ code: "SPEC_INVALID", severity: "error", message: "Bad spec", source: "spec.json", line: 1 }] : [] }
    } })]
export default { sources }
  `,
  )
  const snapshot = await capture(root)
  await writeFile(join(root, file), "later")
  const normalized = await normalizeProject(root, snapshot)
  assert.equal(normalized.declarations.publishedSources, undefined)
  assert.equal(normalized.declarations.entities?.length ?? 0, 0)
  const [first, concurrent] = await Promise.all([
    normalized.prepareSources(),
    normalized.prepareSources(),
  ])
  assert.equal(first, concurrent)
  assert.equal(first.entities?.[0]?.data, "original")
  assert.deepEqual(first.publishedSources?.[0]?.reads, [
    { path: file, revision: digest("original") },
  ])
  assert.equal(
    (await loadProject(root, snapshot, { file, text: "candidate" })).entities?.[0]?.data,
    "candidate",
  )
  await assert.rejects(loadProject(root, snapshot, { file, text: "bad" }), {
    code: "SPEC_INVALID",
    location: { source: file, line: 1 },
  })
})

test("provider assets own their bytes, report revisions and reject conflicting or unsafe output names", async () => {
  const bytes = Uint8Array.of(255, 0, 128)
  const provider = (sourceId: string, path: string) =>
    defineSource({
      sourceId,
      implementationRevision: "1",
      load() {
        return { assets: [{ path, bytes }] }
      },
    })
  const read = async () => ({ text: "", revision: "" })
  const item = provider("first", "samples/file.bin")
  const result = await publishSources([item], read, digest)
  assert.deepEqual(result.receipts[0]?.assets, [
    { path: "samples/file.bin", revision: digest(bytes), bytes: 3 },
  ])
  bytes.fill(0)
  assert.deepEqual([...result.assets.get("samples/file.bin")!], [255, 0, 128])
  await assert.rejects(publishSources([item, provider("other", "samples/file.bin")], read), {
    code: "DOCS_SOURCE_ASSET",
  })
  await assert.rejects(publishSources([provider("bad", "../outside")], read), {
    code: "DOCS_SOURCE_ASSET",
  })
})

test("a provider publishes an original binary project input from the captured revision", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/provider-bytes-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  const bytes = Uint8Array.of(0, 255, 128, 9)
  await writeFile(join(root, "content/sample.bin"), bytes)
  await writeFile(
    join(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"

    export const collections = () => ({})
    export const sources = [defineSource({ sourceId: "media", implementationRevision: "1", async load({ read }) {
      const file = await read("content/sample.bin")
      file.bytes().fill(0)
      return { facts: [], assets: [{ path: "media/sample.bin", bytes: file.bytes() }] }
    } })]
export default { sources }
  `,
  )
  const snapshot = await capture(root)
  await writeFile(join(root, "content/sample.bin"), "updated")
  const definition = await loadProject(root, snapshot)
  assert.deepEqual(definition.sourceAssets?.get("media/sample.bin"), bytes)
  assert.deepEqual(definition.publishedSources?.[0]?.reads, [
    { path: "content/sample.bin", revision: digest(bytes) },
  ])
  const candidate = await loadProject(root, snapshot, { file: "content/sample.bin", text: "新" })
  assert.deepEqual(candidate.sourceAssets?.get("media/sample.bin"), new TextEncoder().encode("新"))
})

test("declared inputs bound provider reads and invalidate reusable output by source and implementation", async () => {
  const cache: Map<string, CachedSource> = new Map()
  let runs = 0
  const sources = new Map([
    ["a", "one"],
    ["b", "two"],
  ])
  const read = async (source: string) => ({
    text: sources.get(source)!,
    revision: sources.get(source)!,
  })
  const provider: SourceInstance<unknown> = defineSource({
    sourceId: "bounded",
    implementationRevision: "v1",
    inputs: ["b", "a"],
    cache: { version: "1", inputs: "context" },
    async load({ read }) {
      runs++
      return {
        facts: [{ id: "schema:a", type: "schema", data: (await read("a")).text, provenance: [] }],
        assets: [{ path: "bytes.bin", bytes: Uint8Array.of(42) }],
      }
    },
  })
  const run = (item = provider) => publishSources([item], read, digest, { cache })
  const original = await run()
  original.facts[0]!.data = "mutated"
  original.assets.get("bytes.bin")!.fill(0)
  const again = await run({ ...provider, inputs: ["a", "b"] })
  assert.equal(runs, 1)
  assert.equal(again.facts[0]?.data, "one")
  assert.deepEqual([...again.assets.get("bytes.bin")!], [42])
  assert.deepEqual(again.receipts, original.receipts)
  sources.set("b", "changed")
  await run()
  await run({ ...provider, implementationRevision: "v2" })
  await run({ ...provider, inputs: undefined })
  assert.equal(runs, 4)
  await assert.rejects(run({ ...provider, implementationRevision: "bad", inputs: ["b"] }), {
    code: "DOCS_SOURCE_INPUT",
  })
})

test("editing a project module invalidates the dev provider cache under a stable declared revision", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/provider-code-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  const code = (value: string) => `import { defineSource } from "@docs-sdk-dev/core/sources"
export const collections = () => ({})
    export const sources = [defineSource({ sourceId: "fixed", implementationRevision: "1", inputs: [], cache: { version: "1", inputs: "context" }, load() {
      return { facts: [{ id: "api:value", type: "api", data: ${JSON.stringify(value)}, provenance: [] }] }
    } })]
export default { sources }`
  const cache: Map<string, CachedSource> = new Map()
  const load = async () =>
    (
      await loadProject(root, await capture(root), undefined, false, {
        sourceCache: createSourceCache({ get: (key) => cache.get(key), save: () => {} }).begin(),
      })
    ).entities?.[0]?.data
  await writeFile(join(root, "docs.config.ts"), code("old"))
  assert.equal(await load(), "old")
  await writeFile(join(root, "docs.config.ts"), code("updated"))
  assert.equal(await load(), "updated")
})

test("cached providers see imported JSON changes even when they declare no source reads", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/provider-json-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(
    join(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"

    import settings from "./content/settings.json" with { type: "json" }
    export const collections = () => ({})
    export const sources = [defineSource({ sourceId: "config", implementationRevision: "1", inputs: [], cache: { version: "1", inputs: "context" }, load() {
      return { facts: [{ id: "api:value", type: "api", data: settings.value, provenance: [] }] }
    } })]
export default { sources }
  `,
  )
  const cache: Map<string, CachedSource> = new Map()
  for (const scoped of [false, true]) {
    if (scoped) await writeFile(join(root, "docs.inputs.json"), '{"schemaVersion":1,"include":[]}')
    for (const value of ["before", "after"]) {
      await writeFile(join(root, "content/settings.json"), JSON.stringify({ value }))
      const { entities } = await loadProject(root, await capture(root), undefined, false, {
        sourceCache: createSourceCache({ get: (key) => cache.get(key), save: () => {} }).begin(),
      })
      assert.equal(entities?.[0]?.data, value)
    }
  }
})

test("lazy provider imports match the snapshot before outputs enter the cache", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/provider-lazy-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  await mkdir(join(root, "shared"))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(join(root, "docs.inputs.json"), '{"schemaVersion":1,"include":[]}')
  await writeFile(
    join(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"

    import { writeFile } from "node:fs/promises"
    export const collections = () => ({})
    export const sources = [defineSource({ sourceId: "lazy", implementationRevision: "1", inputs: [], cache: { version: "1", inputs: "context" }, async load() {
      const { default: settings } = await import("./shared/settings.json", { with: { type: "json" } })
      if (settings.value === "transient")
        await writeFile(new URL("../shared/settings.json", import.meta.url), '{"value":"first"}')
      return { facts: [{ id: "api:value", type: "api", data: settings.value, provenance: [] }] }
    } })]
export default { sources }
  `,
  )
  const cache: Map<string, CachedSource> = new Map()
  const settings = join(root, "shared/settings.json")
  await writeFile(settings, '{"value":"first"}')
  await assert.rejects(
    loadProject(root, await capture(root), undefined, false, {
      sourceCache: createSourceCache({ get: (key) => cache.get(key), save: () => {} }).begin(),
    }),
    {
      code: "DOCS_SNAPSHOT_INPUT",
      location: { source: "shared/settings.json" },
    },
  )
  assert.equal(cache.size, 0)
  await writeFile(join(root, "docs.inputs.json"), '{"schemaVersion":1,"include":["shared"]}')
  const first = await capture(root)
  await writeFile(settings, '{"value":"changed"}')
  await assert.rejects(
    loadProject(root, first, undefined, false, {
      sourceCache: createSourceCache({ get: (key) => cache.get(key), save: () => {} }).begin(),
    }),
    { code: "DOCS_PLAN_STALE" },
  )
  assert.equal(cache.size, 0)
  const transient = '{"value":"transient"}'
  await writeFile(settings, transient)
  await assert.rejects(
    loadProject(root, first, undefined, false, {
      sourceCache: createSourceCache({ get: (key) => cache.get(key), save: () => {} }).begin(),
    }),
    {
      code: "DOCS_PLAN_STALE",
      location: { source: "shared/settings.json" },
    },
  )
  assert.equal(await readFile(settings, "utf8"), transient)
  assert.equal(cache.size, 0)
  await writeFile(settings, '{"value":"first"}')
  assert.equal(
    (
      await loadProject(root, first, undefined, false, {
        sourceCache: createSourceCache({ get: (key) => cache.get(key), save: () => {} }).begin(),
      })
    ).entities?.[0]?.data,
    "first",
  )
  await writeFile(settings, '{"value":"changed"}')
  assert.equal(
    (
      await loadProject(root, await capture(root), undefined, false, {
        sourceCache: createSourceCache({ get: (key) => cache.get(key), save: () => {} }).begin(),
      })
    ).entities?.[0]?.data,
    "changed",
  )
})

test("an asynchronous cache completes its write before the next independent reader can reuse it", async () => {
  const entries: Map<string, CachedSource> = new Map()
  let calls = 0
  const provider = defineSource({
    sourceId: "help",
    implementationRevision: "1",
    inputs: [],
    cache: { version: "1", inputs: "context" },
    load() {
      calls++
      return { facts: [] }
    },
  })
  const cache: SourceCacheStore = {
    async get(id) {
      return entries.get(id)
    },
    async save(next) {
      await new Promise<void>((done) => setImmediate(done))
      for (const [key, value] of next) entries.set(key, value)
    },
  }
  const run = () =>
    publishSources(
      [provider],
      async () => {
        throw Error("Unexpected source read")
      },
      digest,
      { cache, hostRevision: "1" },
    )
  await run()
  assert.equal(entries.size, 1)
  await run()
  assert.equal(calls, 1)
})

test("a new upstream commit invalidates a provider that derives evidence from unchanged input bytes", async () => {
  const cache = new Map()
  const source = "content/sources/sessions/api.json"
  const provider: SourceInstance<unknown> = defineSource({
    sourceId: "upstream",
    implementationRevision: "1",
    inputs: [source],
    cache: { version: "1", inputs: "context" },
    async load({ read }) {
      const input = await read(source)
      return {
        facts: [
          {
            id: "api:session",
            type: "api",
            data: null,
            provenance: [{ source, revision: input.revision, git: input.git }],
          },
        ],
      }
    },
  })
  for (const commit of ["a".repeat(40), "b".repeat(40)]) {
    const git = { source: "sessions", path: "api.json", commit, ownership: "upstream" as const }
    const result = await publishSources(
      [provider],
      async () => ({ text: "{}", revision: "same", git }),
      undefined,
      { cache },
    )
    assert.deepEqual(result.facts[0]!.provenance[0]!.git, git)
    assert.deepEqual(result.receipts[0]!.reads[0]!.git, git)
  }
})

test("a typed provider input captures the same source receipt as its path", async () => {
  const { source } = await import("@docs-sdk-dev/core")
  const input = source.file("./examples/data.json")
  const provider: SourceInstance<unknown> = defineSource({
    sourceId: "typed",
    implementationRevision: "1",
    inputs: [input],
    cache: { version: "1", inputs: "context" },
    async load({ read }) {
      assert.equal((await read(input.path)).text, "{}")
      return { facts: [] }
    },
  })
  const result = await publishSources([provider], async () => ({ text: "{}", revision: "one" }))
  assert.deepEqual(result.receipts[0]?.reads, [{ path: "examples/data.json", revision: "one" }])
})

async function publishSources(
  sources: readonly SourceInstance<unknown>[],
  read: ReadSource,
  _digest?: typeof digest,
  reuse?: { cache: Map<string, CachedSource> | SourceCacheStore; hostRevision?: string },
) {
  const cache = reuse?.cache
  const store =
    cache instanceof Map
      ? {
          get: (key: string) => cache.get(key),
          save: (entries: ReadonlyMap<string, CachedSource>) => {
            for (const [key, value] of entries) cache.set(key, value)
          },
        }
      : cache
  const transaction = store && createSourceCache(store).begin()
  const inputs = sources.flatMap((source) =>
    (source.inputs ?? []).map((input) => (typeof input === "string" ? input : input.path)),
  )
  const named = sources.map((from) => ({ id: from.sourceId!, from }))
  const result = await createSourceSession(
    read,
    inputs,
    undefined,
    [],
    true,
    transaction && { cache: transaction, hostRevision: reuse?.hostRevision ?? "test" },
  ).publish(named)
  await transaction?.commit()
  return result
}
