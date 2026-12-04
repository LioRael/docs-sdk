import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { appendFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { buildSite } from "@docs-sdk-dev/site"
import { openDocs } from "@docs-sdk-dev/reader"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"
import { createMeilisearchPublisher, meilisearch } from "@docs-sdk-dev/node/meilisearch"
import {
  createRetrieval,
  defineSearch,
  openPublicSearchCorpus,
  type SearchAdapter,
} from "@docs-sdk-dev/reader/retrieval"
import type { SearchIndex } from "@docs-sdk-dev/reader/search"

const revision = "a".repeat(64)
const french = "section:guide/install#setup@locale=fr"
const english = "section:guide/install#setup@locale=en"
const index: SearchIndex = {
  schemaVersion: 1,
  entries: [french, english].map((section, number) => {
    const locale = number === 0 ? "fr" : "en"
    return {
      document: `document:guide/install@locale=${locale}`,
      section,
      route: `/${locale}/guide/install/#setup`,
      context: { locale },
      title: "Installation",
      heading: "Setup",
      subheadings: [{ anchor: "install-keys", text: "Install keys" }],
      snippet: "Install keys with the command line.",
      sources: [`content/${locale}/install.md`],
      terms: { install: 3, keys: 2 },
      length: 5,
    }
  }),
}

test("native retrieval returns a ranked citation pinned to the selected edition", async () => {
  const { hits, schemaVersion, engine } = await createRetrieval({ revision, index }).query(
    "install keys",
    { context: { locale: "en" } },
  )
  assert.equal(engine, "native")
  assert.equal(schemaVersion, 1)
  assert.deepEqual(
    hits.map(({ rank, citation }) => ({ rank, ...citation })),
    [
      {
        rank: 1,
        revision,
        document: "document:guide/install@locale=en",
        section: english,
        route: "/en/guide/install/#install-keys",
        context: { locale: "en" },
        sources: ["content/en/install.md"],
      },
    ],
  )
})

test("a custom engine only ranks local candidates and cannot supply evidence or count denied rows", async () => {
  const denied = {
    section: "section:guide/secret",
    score: 1,
    title: "secret title",
    route: "/secret/",
    snippet: "secret snippet",
  }
  const offsets: number[] = []
  const adapter: SearchAdapter = {
    id: "custom-engine",
    query({ revision: pin, offset }) {
      assert.equal(pin, revision)
      offsets.push(offset)
      if (offset === 0) return [denied, ...Array.from({ length: 49 }, () => ({ section: french }))]
      return [{ section: english, score: 0.75, title: "forged title" }]
    },
  }
  const scoped = createRetrieval({
    revision,
    index,
    audience: "public",
    search: defineSearch({ adapter }),
  })
  const output = await scoped.query("install keys", { context: { locale: "en" }, limit: 1 })
  assert.deepEqual(offsets, [0, 50])
  assert.equal(output.hits[0]?.result.title, "Installation")
  assert.equal(output.hits[0]?.result.score, 0.75)
  assert.equal(output.hits[0]?.rank, 1)
  assert.equal(output.engine, "custom-engine")
  assert.doesNotMatch(JSON.stringify(output), /secret|forged|Count|total/)
  const empty = createRetrieval({
    revision,
    index: { schemaVersion: 1, entries: [] },
    audience: "public",
    search: { adapter },
  })
  assert.deepEqual((await empty.query("install keys")).hits, [])
  assert.deepEqual(offsets, [0, 50])
})

test("timeout falls back to native, while client cancellation stops the original query", async () => {
  let adapterSignal: AbortSignal | undefined
  const adapter: SearchAdapter = {
    id: "slow-engine",
    async query({ signal }) {
      adapterSignal = signal
      await delay(2000, undefined, { signal })
      return []
    },
  }
  const create = (fallback: "native" | "error") =>
    createRetrieval({
      revision,
      index,
      audience: "public",
      search: { adapter, timeoutMs: 10, fallback },
    })
  const fallback = await create("native").query("install")
  assert.equal(adapterSignal?.aborted, true)
  assert.equal(fallback.fallback, "adapter-unavailable")
  assert.equal(fallback.engine, "native")
  await assert.rejects(() => create("error").query("install"), { code: "DOCS_SEARCH_UNAVAILABLE" })
  const controller = new AbortController()
  const active = create("native").query("install", { signal: controller.signal })
  controller.abort()
  await assert.rejects(active, { name: "AbortError" })
})

test("a scoped provider reports a bounded scan without publishing a hit count", async () => {
  const adapter = {
    id: "bounded-engine",
    query: () => [{ section: french }],
  }
  const retrieval = createRetrieval({
    revision,
    index,
    audience: "public",
    search: { adapter, scanLimit: 1 },
  })
  assert.deepEqual(await retrieval.query("install", { context: { locale: "en" } }), {
    schemaVersion: 1,
    revision,
    engine: "bounded-engine",
    hits: [],
    scanLimitReached: true,
  })
  if (false) {
    // @ts-expect-error request-authorized corpora cannot use a public provider
    createRetrieval({ revision, index, audience: "authorized", search: { adapter } })
  }
})

const endpoint = process.env.DOCS_SDK_TEST_MEILISEARCH
test(
  "Meilisearch indexes an independently built public Site and retains exact revisions",
  {
    skip: !endpoint && "Set DOCS_SDK_TEST_MEILISEARCH to a disposable server URL.",
    timeout: 120_000,
  },
  async (t) => {
    assert.ok(endpoint)
    const tmp = ".docs-sdk"
    await mkdir(tmp, { recursive: true })
    const root = await mkdtemp(join(tmp, "meili-"))
    t.after(() => rm(root, { recursive: true, force: true }))
    await cp("examples/access-site", root, {
      recursive: true,
      filter: (path) => !/(?:^|\/)(?:dist|node_modules|\.docs-sdk)(?:\/|$)/.test(path),
    })
    const welcome = join(root, "content/pages/guide/welcome.md")
    await appendFile(welcome, "\nPublic survey token: hydromapping.\n")
    const { inventoryRevision, buildRevision } = await buildSite(root, { ssr: true })
    const host = {
      readBytes: (path: string) => readFile(join(root, "dist/site", path)),
      sha256: (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex"),
    }
    const request = {
      endpoint,
      namespace: `docs_sdk_test_${process.pid}_${Date.now()}`,
      apiKey: process.env.DOCS_SDK_TEST_MEILISEARCH_KEY,
    }
    const publisher = createMeilisearchPublisher(request)
    t.after(() => publisher.retire(inventoryRevision))
    const corpus = await openPublicSearchCorpus(inventoryRevision, host)
    assert.doesNotMatch(JSON.stringify(corpus.index), /calibration|orchid|fern/i)
    const receipt = await publisher.publish(corpus)
    assert.equal(receipt.entries, corpus.index.entries.length)
    await publisher.publish(corpus)
    const publicSearch = defineSearch({
      adapter: meilisearch({
        ...request,
        apiKey: process.env.DOCS_SDK_TEST_MEILISEARCH_SEARCH_KEY ?? request.apiKey,
      }),
      fallback: "error",
    })
    const docs = await openDocs({ revision: inventoryRevision, host, publicSearch })
    const response = await docs.retrieve("hydromapping")
    assert.equal(response.engine, "meilisearch")
    assert.match(response.hits[0]?.result.route ?? "", /^\/guide\/welcome\//)
    assert.equal(response.hits[0]?.citation.revision, buildRevision)
    assert.equal(response.hits[0]?.citation.inventoryRevision, inventoryRevision)
    assert.deepEqual(await docs.search("orchid"), [])
    const runtime = createDocsRuntime({ reader: docs })
    assert.equal(
      (await runtime.search("hydromapping"))[0]?.section,
      response.hits[0]?.result.section,
    )

    await rm(welcome)
    await writeFile(
      join(root, "content/pages/guide/survey.md"),
      "# Survey\n\nPublic log token: cartometry.\n",
    )
    const updated = await buildSite(root, { ssr: true })
    assert.notEqual(updated.inventoryRevision, inventoryRevision)
    t.after(() => publisher.retire(updated.inventoryRevision))
    await publisher.publish(await openPublicSearchCorpus(updated.inventoryRevision, host))
    const latest = await openDocs({ revision: updated.inventoryRevision, host, publicSearch })
    assert.deepEqual(await latest.search("hydromapping"), [])
    assert.match((await latest.search("cartometry"))[0]?.route ?? "", /^\/guide\/survey\//)
    assert.deepEqual(
      await docs.search("hydromapping"),
      response.hits.map(({ result }) => result),
    )
    await publisher.retire(inventoryRevision)
    await assert.rejects(() => docs.retrieve("hydromapping"), { code: "DOCS_SEARCH_UNAVAILABLE" })
  },
)
