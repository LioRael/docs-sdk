import assert from "node:assert/strict"
import { readFile, mkdir, mkdtemp, rm, cp, rename, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { test } from "node:test"
import { buildPublication } from "@docs-sdk-dev/next/build"
import { buildSite } from "@docs-sdk-dev/site"
import { createSearchStore } from "@docs-sdk-dev/web/search-behavior"
import { renderNativePage } from "../examples/react/src/native-page.ts"
import { createReader } from "@docs-sdk-dev/reader"
import { createCompiler, documentMarkdown } from "@docs-sdk-dev/core"
import { createElement, Fragment } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { defineTheme, DocsAccess, DocumentContent } from "@docs-sdk-dev/react/server"
import { checkRenderedDocumentAnchors } from "@docs-sdk-dev/react/validation"
import { openPublication, publicPublication } from "../packages/next/src/publication.ts"

test("the public Next opener coalesces reads and follows atomic publication replacement", async t => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/publication-replacement-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const file = resolve(root, "publication.json")
  const release = (buildRevision: string) => JSON.stringify({ manifest: { schemaVersion: 1, buildRevision, documents: [] }, documents: [] })
  await writeFile(file, release("first"))
  const open = publicPublication(file)
  const [first, concurrent] = await Promise.all([open(), open()])
  assert.equal(first, concurrent)
  await writeFile(file + ".new", release("second"))
  await rename(file + ".new", file)
  const second = await open()
  assert.notEqual(first, second)
  assert.equal(first.manifest.buildRevision, "first")
  assert.equal(second.manifest.buildRevision, "second")
  assert.notEqual(await openPublication(file), second)
})

test("React checks final output from custom renderer components for missing, moved and duplicate anchors", async () => {
  const compiler = createCompiler(async () => ({ text: "", revision: "r" }), undefined, undefined, { renderPlan: true })
  const document = await compiler.page({ file: "guide.md", sourceRevision: "r", scope: "guide", id: "a", title: "Guide",
    parts: [{ markdown: "## Install\n\nUse the package.\n\n## Verify\n\nDone." }] })
  const unmodified = renderToStaticMarkup(createElement(DocumentContent, { document }))
  assert.doesNotMatch(unmodified, /data-docs-anchor-contract/)
  const output = (mode: "preserve" | "missing" | "duplicate") => {
    function Heading({ id, label }: { id?: string; label: import("react").ReactNode }) {
      return createElement(Fragment, null, createElement("h2", { id: mode !== "missing" ? id : undefined }, label),
        mode === "duplicate" && createElement("span", { id }))
    }
    return renderToStaticMarkup(createElement(DocumentContent, { document, renderers: {
      heading: ({ node, children }) => createElement(Heading, { id: node.anchor, label: children }),
    } }))
  }
  assert.doesNotThrow(() => checkRenderedDocumentAnchors(output("preserve")))
  assert.throws(() => checkRenderedDocumentAnchors(output("missing")), { code: "DOCS_RENDERER_ANCHOR", message: /#install, found 0/ })
  assert.throws(() => checkRenderedDocumentAnchors(output("duplicate")), { code: "DOCS_RENDERER_ANCHOR", message: /#install, found 2/ })
  assert.throws(() => checkRenderedDocumentAnchors(output("missing") + '<h2 id="install">Moved</h2>'), { code: "DOCS_RENDERER_ANCHOR", message: /#install, found 0/ })
  assert.throws(() => checkRenderedDocumentAnchors(output("preserve") + '<span id="install"></span>'), { code: "DOCS_RENDERER_ANCHOR", message: /#install, found 2/ })
})

test("React access slots render only the status and account supplied by the host", () => {
  const html = (props: Parameters<typeof DocsAccess>[0]) => renderToStaticMarkup(createElement(DocsAccess, props))
  assert.match(html({ login: "/sign-in" }), /<a[^>]*href="\/sign-in"[^>]*>Sign in/)
  assert.match(html({ status: "denied", theme: defineTheme({ AccessDenied: () => createElement("output", null, "Restricted") }) }), /<output>Restricted<\/output>/)
  assert.match(html({ status: "locked", upgrade: "/plans" }), /<a[^>]*href="\/plans"[^>]*>View plans/)
  assert.match(html({ account: { name: "<host>" }, logout: "/sign-out" }), /&lt;host&gt;.*method="post".*Sign out/)
})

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
  await mkdir(resolve(root, "lib"))
  for (const entry of ["content", "docs.config.ts", "lib/access.ts", "protected-assets", "site"])
    await cp("examples/next/" + entry, resolve(root, entry), { recursive: true })
  await assert.rejects(buildPublication(root), { code: "DOCS_ACCESS_DELIVERY" })
  const output = await buildPublication(root, undefined, { privateOutput: ".docs-sdk/next-private.json" })
  const { manifest, documents }: import("@docs-sdk-dev/node/internal/web-publication").WebPublication = JSON.parse(await readFile(output.file, "utf8"))
  const document = documents.find(page => page.identity.id === "start")!
  const react = renderNativePage(document, manifest)
  await buildSite(root, { ssr: true })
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
