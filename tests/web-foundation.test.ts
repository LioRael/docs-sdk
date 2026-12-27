import assert from "node:assert/strict"
import { readFile, mkdir, mkdtemp, rm, cp, rename, writeFile } from "node:fs/promises"
import { basename, resolve } from "node:path"
import { test } from "node:test"
import {
  compileWebPublication,
  readNativeWebPublication,
  writeWebPublication,
} from "../packages/node/src/web-publication.ts"
import { buildSite } from "@docs-sdk-dev/site"
import { createSearchStore } from "@docs-sdk-dev/web/search-behavior"
import { renderNativePage } from "../examples/react/src/native-page.ts"
import { createReader } from "@docs-sdk-dev/reader"
import { createCompiler, documentMarkdown, schema } from "@docs-sdk-dev/core"
import { content, defineContentType } from "@docs-sdk-dev/core/content"
import { createRegistry, defineExtension } from "@docs-sdk-dev/core/extensions"
import { createElement, Fragment } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import {
  Content,
  defineTheme,
  DocsAccess,
  DocsPage,
  DocumentContent,
} from "@docs-sdk-dev/react/server"
import { createDocumentPresenter } from "@docs-sdk-dev/web/runtime"
import { checkRenderedDocumentAnchors } from "@docs-sdk-dev/web/content-anchors"
import { openPublication, publicPublication } from "../packages/next/src/publication.ts"
import { buildPublication } from "@docs-sdk-dev/next/build"

test("the public Next opener coalesces reads and follows atomic publication replacement", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/publication-replacement-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const file = resolve(root, "publication.json")
  const release = (buildRevision: string) =>
    JSON.stringify({ manifest: { schemaVersion: 1, buildRevision, documents: [] }, documents: [] })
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

test("Next opens only native module registries that match the publication revision", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/native-inputs-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = "content/pages/guide/native.tsx"
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    resolve(root, source),
    `export default function Native() { return <h1>Native</h1> }\n`,
  )
  const release = await writeWebPublication(root)
  assert.match(await readFile(resolve(root, ".docs-sdk/project.d.ts"), "utf8"), /"guide\/native"/)
  await readNativeWebPublication(root, release.file)
  const View = () => null
  const modules = { [source]: async () => ({ default: View }) }
  const same = await openPublication(release.file, { revision: release.buildRevision, modules })
  assert.equal((await same.readNativeView?.(source))?.default, View)
  assert.equal(await same.readNativeView?.("toString"), undefined)
  assert.equal(
    (await openPublication(release.file, { revision: "stale", modules })).readNativeView,
    undefined,
  )
  await writeFile(resolve(root, "content/pages/guide/added.ts"), "export const helper = 1")
  await assert.rejects(() => readNativeWebPublication(root, release.file), {
    code: "DOCS_NATIVE_VIEW_STALE",
  })
})

test("access-aware host build keeps native receipts and private module paths out of the public publication", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/native-private-inputs-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = "content/pages/guide/private-native.tsx"
  const privateOutput = ".docs-sdk/private.json"
  await mkdir(resolve(root, source, ".."), { recursive: true })
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { defineAccess } from "@docs-sdk-dev/core/access"
export default { access: defineAccess({ context: () => ({}), policies: { member: () => false } }) }
`,
  )
  await writeFile(
    resolve(root, source),
    `export const meta = { access: "member" }
export default function View() { return <h1>Restricted authoring example</h1> }
`,
  )
  await assert.rejects(() => compileWebPublication(root), { code: "DOCS_ACCESS_DELIVERY" })
  const release = await writeWebPublication(root, undefined, undefined, {
    privateOutput,
    beforePublish: async (input) => {
      assert.deepEqual(input.protectedNativeModules, [source])
      assert.deepEqual(input.documents, [])
      assert.ok(input.nativeInputs?.[source])
    },
  })
  const publicJson = await readFile(release.file, "utf8")
  assert.doesNotMatch(
    publicJson,
    /private-native|nativeInputs|protectedNativeModules|Restricted authoring example/,
  )
  const input = await readNativeWebPublication(root, release.file, privateOutput)
  assert.deepEqual(input.protectedNativeModules, [source])
  const privateFile = resolve(root, privateOutput)
  const server = JSON.parse(await readFile(privateFile, "utf8")) as Record<string, unknown>
  await writeFile(privateFile, JSON.stringify({ ...server, buildRevision: "wrong" }))
  await assert.rejects(() => readNativeWebPublication(root, release.file, privateOutput), {
    code: "DOCS_ACCESS_DELIVERY",
  })
})

test("Next route generation respects authored files and replaces only its own routes", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/native-route-files-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const routeFile = resolve(root, "app/(docs-sdk-native)/guide/entry/page.js")
  const source = resolve(root, "content/pages/guide/entry.tsx")
  const publication = ".docs-sdk/next-publication.json"
  await Promise.all([
    mkdir(resolve(routeFile, ".."), { recursive: true }),
    mkdir(resolve(source, ".."), { recursive: true }),
  ])
  await writeFile(
    resolve(root, "host.js"),
    "export const docs = {}; export const renderDocsPage = value => value\n",
  )
  await writeFile(source, `export default function Native() { return <h1>Native</h1> }\n`)
  await writeFile(routeFile, "export default () => null // keep this file\n")
  const options = { entry: "host.js" }
  await assert.rejects(() => buildPublication(root, publication, options), {
    code: "DOCS_NEXT_ROUTE",
  })
  assert.match(await readFile(routeFile, "utf8"), /keep this file/)
  await assert.rejects(() => readFile(resolve(root, publication)), { code: "ENOENT" })
  await rm(routeFile)
  const ready = await buildPublication(root, publication, options)
  const generated = await readFile(routeFile, "utf8")
  assert.ok(generated.includes(ready.buildRevision))
  assert.match(generated, /content\/pages\/guide\/entry\.tsx/)
  await readNativeWebPublication(root, publication)
  await rename(source, resolve(source, "../renamed.tsx"))
  await buildPublication(root, publication, options)
  await assert.rejects(() => readFile(routeFile), { code: "ENOENT" })
  assert.match(
    await readFile(resolve(routeFile, "../../renamed/page.js"), "utf8"),
    /guide\/renamed\.tsx/,
  )
})

test("React semantic fragments share the registry and Context without changing the compiled body", async () => {
  const notice = defineContentType({
    id: "guide/notice",
    name: "notice",
    kind: "block",
    version: 1,
    schema: schema.object({ text: schema.string() }),
    fallback: (settings) => settings.text,
    project: (settings) => [content.paragraph("Notice: " + settings.text)],
  })
  const registry = createRegistry({
    extensions: [defineExtension({ id: "guide", version: "1", contentTypes: [notice] })],
  })
  const compiler = createCompiler(async () => ({ text: "", revision: "r" }))
  const document = await compiler.page({
    file: "guide.tsx",
    sourceRevision: "r",
    scope: "guide",
    id: "author",
    title: "Guide",
    nativeView: { module: "guide.tsx", semantic: true },
    content: content.group([content.heading("Canonical")]),
  })
  const present = createDocumentPresenter([document])
  const render = (retain: boolean) =>
    renderToStaticMarkup(
      createElement(DocsPage, {
        page: {
          document,
          ...present(document),
          native: {
            default: ({ children }) =>
              createElement(
                "article",
                null,
                retain && children,
                createElement(Content, {
                  content: [
                    registry.content.notice({ text: "Render independently" }),
                    content.value({ kind: "context", key: "runtime" }),
                  ],
                  projections: registry.projections,
                  context: { runtime: "Bun" },
                  document,
                }),
              ),
          },
        },
      }),
    )
  const html = render(true)
  assert.doesNotThrow(() => checkRenderedDocumentAnchors(html))
  assert.match(html, /Notice: Render independently/)
  assert.match(html, /<p>Bun<\/p>/)
  assert.doesNotMatch(documentMarkdown(document), /Notice: Render independently/)
  assert.throws(() => checkRenderedDocumentAnchors(render(false)), {
    code: "DOCS_NATIVE_VIEW_CONTENT",
  })
})

test("React keeps standalone previews and portable fallbacks in the same prose scope", async () => {
  const compiler = createCompiler(async () => ({ text: "", revision: "r" }))
  const document = await compiler.page({
    file: "guide.md",
    sourceRevision: "r",
    scope: "guide",
    id: "preview",
    title: "Preview",
    parts: [{ markdown: "Portable button.", example: { id: "button", source: "site/button.tsx" } }],
  })
  const html = renderToStaticMarkup(createElement(DocumentContent, { document }))
  assert.match(
    html,
    /<div class="prose"><div [^>]*data-docs-example-frame[^>]*><div data-docs-example-fallback=""><p>Portable button\.<\/p><\/div><div [^>]*data-docs-example="/,
  )
  const restricted = renderToStaticMarkup(
    createElement(DocumentContent, { document, restricted: true }),
  )
  assert.match(restricted, /<div class="prose"><p>Portable button\.<\/p><\/div>/)
  assert.doesNotMatch(restricted, /data-docs-example-frame/)
})

test("native React mounts authored asset URLs in HTML and custom link renderers", async () => {
  const compiler = createCompiler(async () => ({ text: "", revision: "r" }), undefined, undefined, {
    renderPlan: true,
  })
  const asset = "/resource-assets/report.txt"
  const document = await compiler.page({
    file: "guide.md",
    sourceRevision: "r",
    scope: "guide",
    id: "asset-links",
    title: "Asset links",
    parts: [
      {
        markdown: `## Notes

[Report](${asset}) [Notes](#notes) [External](https://example.test/report.txt)`,
      },
    ],
  })
  for (const custom of [false, true]) {
    const html = renderToStaticMarkup(
      createElement(DocumentContent, {
        document,
        resourceBase: "/manual",
        renderers: custom
          ? {
              link: {
                variants: {
                  internal({ node, renderDefault }) {
                    assert.equal(node.href, "/manual" + asset)
                    return createElement("span", { "data-custom-link": "" }, renderDefault())
                  },
                },
              },
            }
          : undefined,
      }),
    )
    assert.ok(html.includes(`href="/manual${asset}"`))
    assert.ok(html.includes('href="#notes"'))
    assert.ok(html.includes('href="https://example.test/report.txt"'))
    assert.equal(html.includes("data-custom-link"), custom)
  }
  const unmounted = renderToStaticMarkup(createElement(DocumentContent, { document }))
  assert.ok(unmounted.includes(`href="${asset}"`))
})

test("React checks final output from custom renderer components for missing, moved and duplicate anchors", async () => {
  const compiler = createCompiler(async () => ({ text: "", revision: "r" }), undefined, undefined, {
    renderPlan: true,
  })
  const document = await compiler.page({
    file: "guide.md",
    sourceRevision: "r",
    scope: "guide",
    id: "a",
    title: "Guide",
    parts: [{ markdown: "## Install\n\nUse the package.\n\n## Verify\n\nDone." }],
  })
  const unmodified = renderToStaticMarkup(createElement(DocumentContent, { document }))
  assert.doesNotMatch(unmodified, /data-docs-anchor-contract/)
  const output = (mode: "preserve" | "missing" | "duplicate" | "hidden") => {
    function Heading({ id, label }: { id?: string; label: import("react").ReactNode }) {
      return createElement(
        Fragment,
        null,
        createElement(
          "h2",
          { id: mode !== "missing" ? id : undefined, hidden: mode === "hidden" },
          label,
        ),
        mode === "duplicate" && createElement("span", { id }),
      )
    }
    return renderToStaticMarkup(
      createElement(DocumentContent, {
        document,
        renderers: {
          heading: ({ node, children }) =>
            createElement(Heading, { id: node.anchor, label: children }),
        },
      }),
    )
  }
  assert.doesNotThrow(() => checkRenderedDocumentAnchors(output("preserve")))
  assert.throws(() => checkRenderedDocumentAnchors(output("hidden")), {
    code: "DOCS_RENDERER_ANCHOR",
    message: /#install, found 0/,
  })
  assert.throws(() => checkRenderedDocumentAnchors(output("missing")), {
    code: "DOCS_RENDERER_ANCHOR",
    message: /#install, found 0/,
  })
  assert.throws(() => checkRenderedDocumentAnchors(output("duplicate")), {
    code: "DOCS_RENDERER_ANCHOR",
    message: /#install, found 2/,
  })
  assert.throws(
    () => checkRenderedDocumentAnchors(output("missing") + '<h2 id="install">Moved</h2>'),
    { code: "DOCS_RENDERER_ANCHOR", message: /#install, found 0/ },
  )
  assert.throws(
    () => checkRenderedDocumentAnchors(output("preserve") + '<span id="install"></span>'),
    { code: "DOCS_RENDERER_ANCHOR", message: /#install, found 2/ },
  )
})

test("React access slots render only the status and account supplied by the host", () => {
  const html = (props: Parameters<typeof DocsAccess>[0]) =>
    renderToStaticMarkup(createElement(DocsAccess, props))
  assert.match(html({ login: "/sign-in" }), /<a[^>]*href="\/sign-in"[^>]*>Sign in/)
  assert.match(
    html({
      status: "denied",
      theme: defineTheme({ AccessDenied: () => createElement("output", null, "Restricted") }),
    }),
    /<output>Restricted<\/output>/,
  )
  assert.match(
    html({ status: "locked", upgrade: "/plans" }),
    /<a[^>]*href="\/plans"[^>]*>View plans/,
  )
  assert.match(
    html({ account: { name: "<host>" }, logout: "/sign-out" }),
    /&lt;host&gt;.*method="post".*Sign out/,
  )
})

test("search suggestions are opt-in and never add blank queries to history", async () => {
  const selected: string[] = []
  const options = {
    historyLimit: 3,
    search: async (text: string) => [text.trim() || "suggestion"],
    select: (item: string) => selected.push(item),
  }
  const regular = createSearchStore(options)
  await regular.start()
  await regular.query(" ")
  assert.equal(regular.snapshot().status, "idle")
  const catalog = createSearchStore({ ...options, searchOnEmpty: true })
  await catalog.start()
  assert.deepEqual(catalog.snapshot().results, ["suggestion"])
  await catalog.query("join")
  await catalog.query("")
  catalog.select("suggestion")
  assert.deepEqual(selected, ["suggestion"])
  assert.deepEqual(catalog.snapshot().history, [])
})

test("the shared search store keeps stable snapshots and drops canceled and stale responses", async () => {
  const requests = new Map<string, { signal: AbortSignal; answer(values: string[]): void }>()
  const store = createSearchStore<string>({
    initialQuery: "initial",
    search: storeSearch,
  })
  const initial = store.snapshot()
  assert.equal(initial.text, "initial")
  assert.equal(store.serverSnapshot(), initial)
  const first = store.query("old")
  await store.start()
  assert.equal(requests.has("initial"), false)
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
  const destroyed = createSearchStore({ initialQuery: "discarded", search: storeSearch })
  destroyed.destroy()
  await destroyed.start()
  assert.equal(requests.has("discarded"), false)

  function storeSearch(text: string, { signal }: { signal: AbortSignal }) {
    return new Promise<string[]>((answer) => requests.set(text, { signal, answer }))
  }
})

test("Solid Site and the native React host preserve the compiler's anchors and links", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/framework-parity-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "lib"))
  for (const entry of [
    "content",
    "docs.config.ts",
    "lib/access.ts",
    "protected-assets",
    "public",
    "site",
  ])
    await cp("examples/next/" + entry, resolve(root, entry), {
      recursive: true,
      filter: (source) =>
        ![
          "native-author.tsx",
          "native-client.tsx",
          "native-layout.tsx",
          "confidential.tsx",
          "_components",
        ].includes(basename(source)),
    })
  await assert.rejects(buildPublication(root), { code: "DOCS_ACCESS_DELIVERY" })
  const output = await buildPublication(root, undefined, {
    privateOutput: ".docs-sdk/next-private.json",
  })
  const { manifest, documents } = JSON.parse(
    await readFile(output.file, "utf8"),
  ) as import("@docs-sdk-dev/node/publication").WebPublication
  const document = documents.find((page) => page.identity.id === "start")!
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

test("the Next registry includes package components in public projections only", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/private-package-island-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await mkdir(resolve(root, "content/extensions"), { recursive: true })
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  await writeFile(
    resolve(root, "docs.config.ts"),
    `
    import { defineAccess } from "@docs-sdk-dev/core/access"
    export default {
      dimensions: { detail: { kind: "preference", values: ["summary", "full"], default: "summary" } },
      access: defineAccess({
        context: request => request.headers.has("authorization"),
        policies: { members: allowed => allowed },
      }),
    }
  `,
  )
  await writeFile(
    resolve(root, "content/extensions/members.extension.ts"),
    `
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    import { defineComponent, source } from "@docs-sdk-dev/core"
    export default defineExtension({
      id: "members", version: "1.0.0",
      components: [defineComponent({
        name: "MemberBadge", framework: "react",
        web: source.packageModule("@private-members/browser/badge"),
        markdown: () => "Member badge preview.",
      })],
    })
  `,
  )
  await writeFile(resolve(root, "content/pages/guide/public.md"), "# Public document")
  await writeFile(
    resolve(root, "content/pages/guide/private.mdx"),
    "---\naccess: members\n---\n# Member document\n\n<MemberBadge />\n",
  )
  const privateOutput = ".docs-sdk/private.json"
  const built = await buildPublication(root, undefined, { privateOutput })
  assert.doesNotMatch(await readFile(built.file, "utf8"), /private-members|Member document/)
  const registryPath = resolve(root, ".docs-sdk/package-islands.mjs")
  assert.equal(
    await readFile(registryPath, "utf8"),
    "export function PackageIslands() { return null }\n",
  )
  assert.match(
    await readFile(resolve(root, privateOutput), "utf8"),
    /@private-members\/browser\/badge/,
  )
  await writeFile(
    resolve(root, "content/pages/guide/public.mdx"),
    '# Public document\n\n<When detail="full">\n\n<MemberBadge />\n\n</When>\n',
  )
  await rm(resolve(root, "content/pages/guide/public.md"))
  await buildPublication(root, undefined, { privateOutput })
  assert.match(await readFile(registryPath, "utf8"), /import\("@private-members\/browser\/badge"\)/)
})
