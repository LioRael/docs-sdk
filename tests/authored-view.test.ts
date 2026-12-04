import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import test from "node:test"
import {
  checkRenderedDocumentAnchors,
  staticNativeHeadings,
} from "@docs-sdk-dev/web/content-anchors"
import { createSearch, type SearchIndex } from "@docs-sdk-dev/reader/search"
import { buildSite } from "../packages/cli/src/operations.ts"

test("a native Document View presents existing Markdown and composed bodies", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/authored-view-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await Promise.all(
    ["content/pages/guide", "content/views", "content/templates", "site", "public"].map((path) =>
      mkdir(resolve(root, path), { recursive: true }),
    ),
  )
  async function put(path: string, source: string) {
    await writeFile(resolve(root, path), source)
  }
  const guide = "content/pages/guide/policy.md"
  await put("package.json", '{"private":true,"type":"module"}')
  await put(guide, "# Backup policy\n\n## Recovery\n\nRetain seven days of archives.")
  await put(
    "site/reading-view.tsx",
    `
    import { Content } from "@docs-sdk-dev/solid"
    export default function View() { return <section data-owned-view><Content /></section> }
  `,
  )
  await put(
    "content/views/status.view.ts",
    `
    import { content } from "@docs-sdk-dev/core/content"
    import { defineView } from "@docs-sdk-dev/core/authoring"
    export default defineView({ id: "status", title: "Backup status",
      content: [content.group([content.heading("History"), content.paragraph("Six archives verified.")])],
      view: { module: "site/reading-view.tsx", layout: "full" }
    })
  `,
  )
  const templatePage = "content/pages/guide/schedule.doc.json"
  await put(
    "content/templates/schedule.template.ts",
    `
    export default { id: "schedule", sections: [{ id: "body", build: () => ({ markdown: "## Frequency\\n\\nA daily verified backup." }) }] }
  `,
  )
  await put(
    templatePage,
    JSON.stringify({
      kind: "template",
      schemaVersion: 2,
      template: "schedule",
      title: "Backup schedule",
      data: {},
    }),
  )
  const configure = (module: string) =>
    put(
      "docs.config.ts",
      `
    import { readFileSync } from "node:fs"
    import { readPage } from "@docs-sdk-dev/core"
    const native = (path, id, module) => {
      const { order, ...page } = readPage(id, readFileSync(new URL(path, import.meta.url), "utf8"), path.slice(2))
      return { ...page, nativeView: { module, semantic: true } }
    }
    export default { pages: [
      native("./${guide}", "guide/policy.md", ${JSON.stringify(module)}),
      native("./${templatePage}", "guide/schedule.doc.json", "site/reading-view.tsx"),
    ] }
  `,
    )
  await configure("site/reading-view.tsx")
  const built = await buildSite(root)
  assert.equal(built.documents, 3)
  for (const [route, heading, copy] of [
    ["guide/policy", "recovery", "Retain seven days of archives."],
    ["views/status", "history", "Six archives verified."],
    ["guide/schedule", "frequency", "A daily verified backup."],
  ] as const) {
    const html = await readFile(resolve(root, `dist/site/${route}/index.html`), "utf8")
    assert.match(html, new RegExp(`data-owned-view[^]*id="${heading}"`))
    assert.ok(html.includes(copy))
    const markdown = await readFile(resolve(root, `dist/site/content/${route}/index.md`), "utf8")
    assert.ok(markdown.includes(copy))
  }

  await put("public/private-view.tsx", "export default () => null")
  await configure("public/private-view.tsx")
  await assert.rejects(buildSite(root), { code: "DOCS_VIEW_INVALID" })
  const published = await readFile(resolve(root, "dist/site/guide/policy/index.html"), "utf8")
  assert.match(published, /data-owned-view/)
})

test("fallback heading extraction reads only visible, unique anchors in static native markup", () => {
  assert.deepEqual(
    staticNativeHeadings(`
    <h2 id="shell">Theme navigation</h2>
    <div data-docs-native-view>
      <h2 id="first">First <em>solid</em> result<span hidden> Keep hidden</span></h2>
      <section aria-hidden="true"><h2 id="hidden">Unreachable</h2></section>
      <h2 id="duplicate">Ambiguous</h2><div id="duplicate"></div>
      <h2>No stable anchor</h2>
    </div>`),
    [{ anchor: "first", text: "First solid result" }],
  )
})

test("a hidden hybrid body cannot satisfy the authored heading contract", () => {
  const contract = JSON.stringify({ source: "/guide/recovery/", headings: ["repair"], anchors: [] })
  for (const style of ["display:none", "visibility: hidden"]) {
    assert.throws(
      () =>
        checkRenderedDocumentAnchors(`
      <div data-docs-native-contract='${contract}'>
        <div style="${style}" data-docs-native-body><h2 id="repair">Repair</h2></div>
      </div>`),
      { code: "DOCS_NATIVE_VIEW_CONTENT" },
    )
  }
})

test("a native-only static view contributes heading observations to search", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/observed-headings-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const folder = resolve(root, "content/pages/guide")
  await mkdir(folder, { recursive: true })
  await writeFile(
    resolve(folder, "status.tsx"),
    'export default function Page() { return <h2 id="verification">Artifact verification checksum</h2> }',
  )
  await writeFile(
    resolve(folder, "dynamic.tsx"),
    `
    export const interactive = true
    export default function Page() { return <h2 id="runtime">Run diagnostic probe</h2> }
  `,
  )
  await buildSite(root)
  const index: SearchIndex = JSON.parse(
    await readFile(resolve(root, "dist/site/search.json"), "utf8"),
  )
  const results = createSearch(index).query("verification checksum").results
  assert.deepEqual(
    results.map((entry) => [entry.route, entry.origin, entry.sources]),
    [["/guide/status/#verification", "native-ssr-headings", ["content/pages/guide/status.tsx"]]],
  )
  assert.equal(createSearch(index).query("diagnostic probe").results.length, 0)
  const markdown = await readFile(resolve(root, "dist/site/content/guide/status/index.md"), "utf8")
  assert.doesNotMatch(markdown, /Artifact verification checksum/)
})
