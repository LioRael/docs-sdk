import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises"
import { join } from "node:path"
import { runProviders, type ContentProvider, type ProviderCache } from "@docs-sdk-dev/core"
import { capture, digest, loadProject } from "../packages/node/src/project.ts"

test("independent providers share captured reads and retain their own source revisions and diagnostics", async () => {
  let reads = 0
  const provider: ContentProvider = {
    id: "one",
    revision: "r1",
    async collect(read) {
      const [file] = await Promise.all([read("spec.json"), read("spec.json")])
      return {
        entities: [{ type: "schema", id: "schema:api", data: file.text, provenance: [] }],
        diagnostics: [
          { code: "SPEC_COVERAGE", severity: "warning", message: "Description missing." },
        ],
      }
    },
  }
  const result = await runProviders([provider, { ...provider, id: "two" }], async () => ({
    text: "{}",
    revision: "r" + ++reads,
  }))
  assert.equal(reads, 1)
  assert.equal(result.entities.length, 2)
  assert.deepEqual(
    result.receipts.map((item) => [item.id, item.inputs, item.diagnostics[0]?.code]),
    [
      ["one", [{ source: "spec.json", revision: "r1" }], "SPEC_COVERAGE"],
      ["two", [{ source: "spec.json", revision: "r1" }], "SPEC_COVERAGE"],
    ],
  )
  await assert.rejects(
    runProviders([provider, provider], async () => ({ text: "", revision: "r" })),
    { code: "DOCS_PROVIDER_INVALID" },
  )
})

test("provider declarations are verified for fresh and cached results and retained in receipts", async () => {
  const cache: ProviderCache = new Map()
  const read = async () => ({ text: "", revision: "input-r1" })
  let calls = 0
  const provider: ContentProvider = {
    id: "declared",
    revision: "v1",
    inputs: ["schema.json"],
    declaration: {
      outputs: ["entities"],
      entityTypes: ["schema"],
      runtime: "node",
      credentialNames: ["SCHEMA_TOKEN"],
    },
    collect() {
      calls++
      return { entities: [{ id: "schema:one", type: "schema", data: {}, provenance: [] }] }
    },
  }
  const run = (item = provider) => runProviders([item], read, undefined, { cache })
  const first = await run()
  const second = await run()
  assert.equal(calls, 1)
  assert.deepEqual(second.receipts, first.receipts)
  assert.deepEqual(second.receipts[0]?.declaration, {
    ...provider.declaration,
    refresh: "captured-inputs",
  })

  const entry = cache.get(provider.id)!
  cache.set(provider.id, {
    ...entry,
    output: {
      entities: [
        { ...entry.output.entities[0]!, relations: [{ target: "schema:two", type: "references" }] },
      ],
    },
  })
  await assert.rejects(run(), {
    code: "DOCS_PROVIDER_DECLARATION",
    message: "Provider emitted undeclared relations.",
  })
  assert.equal(calls, 1)
  await assert.rejects(
    run({ ...provider, declaration: { outputs: ["entities"], entityTypes: ["field"] } }),
    {
      code: "DOCS_PROVIDER_DECLARATION",
      message: "Provider emitted undeclared entity type schema.",
    },
  )
  assert.equal(calls, 2)
  await assert.rejects(run({ ...provider, declaration: { outputs: ["entities", "entities"] } }), {
    code: "DOCS_PROVIDER_DECLARATION",
  })
  assert.equal(calls, 2)
})

test("project providers read captured and candidate bytes, with located error diagnostics before publication", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/providers-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  const file = "spec.json"
  await writeFile(join(root, file), "original")
  await writeFile(
    join(root, "content/project.ts"),
    `
    export const collections = () => ({})
    export const providers = [{ id: "demo", revision: "1", async collect(read) {
      const file = await read("spec.json")
      return { entities: [{ id: "api:x", type: "api", data: file.text, provenance: [] }],
        diagnostics: file.text === "bad" ? [{ code: "SPEC_INVALID", severity: "error", message: "Bad spec", source: "spec.json", line: 1 }] : [] }
    } }]
  `,
  )
  const snapshot = await capture(root)
  await writeFile(join(root, file), "later")
  const first = await loadProject(root, snapshot)
  assert.equal(first.entities?.[0]?.data, "original")
  assert.deepEqual(first.providerReceipts?.[0]?.inputs, [
    { source: file, revision: digest("original") },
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
  const provider = (id: string, path: string): ContentProvider => ({
    id,
    revision: "1",
    collect() {
      return { entities: [], assets: [{ path, bytes }] }
    },
  })
  const read = async () => ({ text: "", revision: "" })
  const item = provider("first", "samples/file.bin")
  const result = await runProviders([item], read, digest)
  assert.deepEqual(result.receipts[0]?.assets, [
    { path: "samples/file.bin", revision: digest(bytes), bytes: 3 },
  ])
  bytes.fill(0)
  assert.deepEqual([...result.assets.get("samples/file.bin")!], [255, 0, 128])
  await assert.rejects(runProviders([item, provider("other", "samples/file.bin")], read), {
    code: "DOCS_PROVIDER_ASSET",
  })
  await assert.rejects(runProviders([provider("bad", "../outside")], read), {
    code: "DOCS_PROVIDER_ASSET",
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
    join(root, "content/project.ts"),
    `
    export const collections = () => ({})
    export const providers = [{ id: "media", revision: "1", async collect(read) {
      const file = await read("content/sample.bin")
      file.bytes().fill(0)
      return { entities: [], assets: [{ path: "media/sample.bin", bytes: file.bytes() }] }
    } }]
  `,
  )
  const snapshot = await capture(root)
  await writeFile(join(root, "content/sample.bin"), "updated")
  const definition = await loadProject(root, snapshot)
  assert.deepEqual(definition.providerAssets?.get("media/sample.bin"), bytes)
  assert.deepEqual(definition.providerReceipts?.[0]?.inputs, [
    { source: "content/sample.bin", revision: digest(bytes) },
  ])
  const candidate = await loadProject(root, snapshot, { file: "content/sample.bin", text: "新" })
  assert.deepEqual(
    candidate.providerAssets?.get("media/sample.bin"),
    new TextEncoder().encode("新"),
  )
})

test("declared inputs bound provider reads and invalidate reusable output by source and implementation", async () => {
  const cache: import("@docs-sdk-dev/core").ProviderCache = new Map()
  let runs = 0
  const sources = new Map([
    ["a", "one"],
    ["b", "two"],
  ])
  const read = async (source: string) => ({
    text: sources.get(source)!,
    revision: sources.get(source)!,
  })
  const provider: ContentProvider = {
    id: "bounded",
    revision: "v1",
    inputs: ["b", "a"],
    async collect(read) {
      runs++
      return {
        entities: [
          { id: "schema:a", type: "schema", data: (await read("a")).text, provenance: [] },
        ],
        assets: [{ path: "bytes.bin", bytes: Uint8Array.of(42) }],
      }
    },
  }
  const run = (item = provider) => runProviders([item], read, digest, { cache })
  const original = await run()
  original.entities[0]!.data = "mutated"
  original.assets.get("bytes.bin")!.fill(0)
  const again = await run({ ...provider, inputs: ["a", "b"] })
  assert.equal(runs, 1)
  assert.equal(again.entities[0]?.data, "one")
  assert.deepEqual([...again.assets.get("bytes.bin")!], [42])
  assert.deepEqual(again.receipts, original.receipts)
  sources.set("b", "changed")
  await run()
  await run({ ...provider, revision: "v2" })
  await run({ ...provider, inputs: undefined })
  assert.equal(runs, 4)
  await assert.rejects(run({ ...provider, revision: "bad", inputs: ["b"] }), {
    code: "DOCS_PROVIDER_INPUT",
  })
})

test("editing a project module invalidates the dev provider cache under a stable declared revision", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/provider-code-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  const code = (value: string) => `export const collections = () => ({})
    export const providers = [{ id: "fixed", revision: "1", inputs: [], collect() {
      return { entities: [{ id: "api:value", type: "api", data: ${JSON.stringify(value)}, provenance: [] }] }
    } }]`
  const cache: import("@docs-sdk-dev/core").ProviderCache = new Map()
  const load = async () =>
    (await loadProject(root, await capture(root), undefined, cache)).entities?.[0]?.data
  await writeFile(join(root, "content/project.ts"), code("old"))
  assert.equal(await load(), "old")
  await writeFile(join(root, "content/project.ts"), code("updated"))
  assert.equal(await load(), "updated")
})

test("cached providers see imported JSON changes even when they declare no source reads", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/provider-json-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(
    join(root, "content/project.ts"),
    `
    import settings from "./settings.json" with { type: "json" }
    export const collections = () => ({})
    export const providers = [{ id: "config", revision: "1", inputs: [], collect() {
      return { entities: [{ id: "api:value", type: "api", data: settings.value, provenance: [] }] }
    } }]
  `,
  )
  const cache: import("@docs-sdk-dev/core").ProviderCache = new Map()
  for (const scoped of [false, true]) {
    if (scoped) await writeFile(join(root, "docs.inputs.json"), '{"schemaVersion":1,"include":[]}')
    for (const value of ["before", "after"]) {
      await writeFile(join(root, "content/settings.json"), JSON.stringify({ value }))
      const { entities } = await loadProject(root, await capture(root), undefined, cache)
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
    join(root, "content/project.ts"),
    `
    import { writeFile } from "node:fs/promises"
    export const collections = () => ({})
    export const providers = [{ id: "lazy", revision: "1", inputs: [], async collect() {
      const { default: settings } = await import("../shared/settings.json", { with: { type: "json" } })
      if (settings.value === "transient")
        await writeFile(new URL("../shared/settings.json", import.meta.url), '{"value":"first"}')
      return { entities: [{ id: "api:value", type: "api", data: settings.value, provenance: [] }] }
    } }]
  `,
  )
  const cache: import("@docs-sdk-dev/core").ProviderCache = new Map()
  const settings = join(root, "shared/settings.json")
  await writeFile(settings, '{"value":"first"}')
  await assert.rejects(loadProject(root, await capture(root), undefined, cache), {
    code: "DOCS_SNAPSHOT_INPUT",
    location: { source: "shared/settings.json" },
  })
  assert.equal(cache.size, 0)
  await writeFile(join(root, "docs.inputs.json"), '{"schemaVersion":1,"include":["shared"]}')
  const first = await capture(root)
  await writeFile(settings, '{"value":"changed"}')
  await assert.rejects(loadProject(root, first, undefined, cache), { code: "DOCS_PLAN_STALE" })
  assert.equal(cache.size, 0)
  const transient = '{"value":"transient"}'
  await writeFile(settings, transient)
  await assert.rejects(loadProject(root, first, undefined, cache), {
    code: "DOCS_PLAN_STALE",
    location: { source: "shared/settings.json" },
  })
  assert.equal(await readFile(settings, "utf8"), transient)
  assert.equal(cache.size, 0)
  await writeFile(settings, '{"value":"first"}')
  assert.equal((await loadProject(root, first, undefined, cache)).entities?.[0]?.data, "first")
  await writeFile(settings, '{"value":"changed"}')
  assert.equal(
    (await loadProject(root, await capture(root), undefined, cache)).entities?.[0]?.data,
    "changed",
  )
})

test("an asynchronous cache completes its write before the next independent reader can reuse it", async () => {
  const entries: import("@docs-sdk-dev/core").ProviderCache = new Map()
  let calls = 0
  const provider = {
    id: "help",
    revision: "1",
    inputs: [],
    collect() {
      calls++
      return { entities: [] }
    },
  }
  const cache: import("@docs-sdk-dev/core").ProviderCacheStore = {
    async get(id) {
      return entries.get(id)
    },
    async set(id, entry) {
      await new Promise<void>((done) => setImmediate(done))
      entries.set(id, entry)
    },
  }
  const run = () =>
    runProviders(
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
  const provider: import("@docs-sdk-dev/core").ContentProvider = {
    id: "upstream",
    revision: "1",
    inputs: [source],
    async collect(read) {
      const input = await read(source)
      return {
        entities: [
          {
            id: "api:session",
            type: "api",
            data: null,
            provenance: [{ source, revision: input.revision, git: input.git }],
          },
        ],
      }
    },
  }
  for (const commit of ["a".repeat(40), "b".repeat(40)]) {
    const git = { source: "sessions", path: "api.json", commit, ownership: "upstream" as const }
    const result = await runProviders(
      [provider],
      async () => ({ text: "{}", revision: "same", git }),
      undefined,
      { cache },
    )
    assert.deepEqual(result.entities[0]!.provenance[0]!.git, git)
    assert.deepEqual(result.receipts[0]!.inputs[0]!.git, git)
  }
})

test("a typed provider input captures the same source receipt as its path", async () => {
  const { source } = await import("@docs-sdk-dev/core")
  const input = source.file("./examples/data.json")
  const provider: ContentProvider = {
    id: "typed",
    revision: "1",
    inputs: [input],
    async collect(read) {
      assert.equal((await read(input.path)).text, "{}")
      return { entities: [] }
    },
  }
  const result = await runProviders([provider], async () => ({ text: "{}", revision: "one" }))
  assert.deepEqual(result.receipts[0]?.inputs, [{ source: "examples/data.json", revision: "one" }])
})
