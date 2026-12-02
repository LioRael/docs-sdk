import assert from "node:assert/strict"
import { readFile, mkdir, mkdtemp, rm, cp } from "node:fs/promises"
import { resolve } from "node:path"
import { test } from "node:test"
import { compileWebPublication } from "../packages/node/src/web-publication.ts"
import { buildSite } from "@docs-sdk-dev/site"
import { createSearchStore } from "@docs-sdk-dev/web/search-behavior"
import { renderNativePage } from "../examples/react/src/native-page.ts"
import { createReader } from "@docs-sdk-dev/reader"
import { documentMarkdown } from "@docs-sdk-dev/core"

test("the shared search store keeps stable snapshots and drops canceled and stale responses", async () => {
  const requests = new Map<string, { signal: AbortSignal; answer(values: string[]): void }>()
  const store = createSearchStore<string>({ search(text, { signal }) {
    return new Promise(resolve => requests.set(text, { signal, answer: resolve }))
  } })
  const initial = store.snapshot()
  assert.equal(store.serverSnapshot(), initial)
  const first = store.query("old")
  const second = store.query("new")
  assert.equal(requests.get("old")!.signal.aborted, true)
  requests.get("old")!.answer(["obsolete"])
  requests.get("new")!.answer(["current"])
  await Promise.all([first, second])
  const ready = store.snapshot()
  assert.equal(store.snapshot(), ready)
  assert.deepEqual(ready.results, ["current"])
  const third = store.query("abandon")
  store.cancel()
  requests.get("abandon")!.answer(["unused"])
  await third
  assert.equal(store.snapshot().status, "idle")
  assert.deepEqual(store.snapshot().results, [])
  store.destroy()
})

test("Solid Site and the native React host preserve the compiler's anchors and links", async t => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/framework-parity-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const entry of ["content", "docs.config.ts", "site"])
    await cp("examples/next/" + entry, resolve(root, entry), { recursive: true })
  const { manifest, documents } = await compileWebPublication(root)
  const document = documents.find(page => page.identity.id === "start")!
  const react = renderNativePage(document, manifest)
  await buildSite(root)
  const solid = await readFile(resolve(root, "dist/site/guide/start/index.html"), "utf8")
  for (const html of [solid, react]) {
    assert.match(html, /<h1[^>]*>Getting started<\/h1>/)
    assert.match(html, /id="install"/)
    assert.match(html, /href="\/guide\/reference\/#settings"/)
  }
  assert.match(react, /data-slot="docs-copy"/)
  const reader = createReader(manifest, async () => documentMarkdown(document))
  assert.equal(reader.resolve(document.identity).status, "exact")
})
