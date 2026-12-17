import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm } from "node:fs/promises"
import { resolve } from "node:path"
import test from "node:test"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"
import { storybookCatalog } from "../examples/storybook/src/catalog.ts"
import { buildSite } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/node/src/project.ts"

const index = "content/sources/storybook-index.json"
const alertDialog = "components-overlays-alertdialog--"
const entity = (entry: string) => "storybook:lenso-ui/" + alertDialog + entry

test("a Storybook publication traces selected pages and retains entries without pages", async (t) => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(resolve(directory, "storybook-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const name of ["content", "src", "docs.config.ts"])
    await cp(resolve("examples/storybook", name), resolve(root, name), { recursive: true })

  const build = await buildSite(root)
  const site = resolve(root, build.directory)
  const publication = await openPinnedReader(build.inventoryRevision, {
    sha256: digest,
    readBytes: (path) => readFile(resolve(site, path)),
  })
  const sourceRevision = digest(await readFile(resolve(root, index)))
  assert.deepEqual(publication.manifest.sources?.[0]?.reads, [
    { path: index, revision: sourceRevision },
  ])
  assert.deepEqual(publication.manifest.documents.map((document) => document.identity.id).sort(), [
    "components-overlays-alertdialog-default",
    "components-overlays-alertdialog-docs",
  ])
  assert.ok(publication.manifest.semantic)
  const semantic = createSemanticLoader(publication.manifest.semantic, publication.readText)
  const fact = await semantic.resolve(entity("statuses"))
  assert.equal(fact.status, "exact")
  assert.deepEqual(fact.value.provenance, [
    { source: index, revision: sourceRevision, symbol: alertDialog + "statuses" },
  ])
  assert.deepEqual(await semantic.relations(entity("statuses"), { direction: "in" }), [])

  for (const [entry, type] of [
    ["default", "story"],
    ["docs", "docs"],
  ] as const) {
    const doc = "components-overlays-alertdialog-" + entry
    const section = "section:lenso-ui/" + doc + "#preview"
    const edges = await semantic.relations(section, { type: "derivedFrom" })
    assert.deepEqual(
      edges.map((edge) => edge.target),
      [entity(entry)],
    )
    const path = "lenso-ui/" + doc
    const html = await publication.readText(path + "/index.html")
    const markdown = await publication.readText("content/" + path + "/index.md")
    const managerUrl = "?path=" + encodeURIComponent("/" + type + "/" + alertDialog + entry)
    const previewUrl = "iframe.html?id=" + alertDialog + entry
    assert.ok(html.includes(managerUrl))
    assert.ok(
      html.replaceAll(/&(?:amp|#x26|#38);/g, "&").includes(previewUrl + "&viewMode=" + type),
    )
    assert.ok(markdown.includes(managerUrl) && markdown.includes(previewUrl + "&viewMode=" + type))
  }
})

test("the Storybook recipe reports invalid index entries at the captured source", async () => {
  const catalog = storybookCatalog({
    scope: "ui",
    index,
    url: "https://stories.example.com/library",
  })
  const sample = JSON.parse(await readFile(resolve("examples/storybook", index), "utf8")) as {
    entries: Record<string, { id: string }>
  }
  const id = alertDialog + "default"
  sample.entries[id].id = "different-id"
  await assert.rejects(
    async () =>
      catalog.source.load({
        scope: "ui",
        files: [index],
        glob: () => [],
        stat: async () => undefined,
        read: async () => ({ text: JSON.stringify(sample), revision: "fixture" }),
      }),
    {
      code: "DOCS_STORYBOOK_ENTRY",
      location: { source: index },
      message: `Invalid Storybook entry "${id}".`,
    },
  )
  assert.throws(() => storybookCatalog({ scope: "ui", index, url: "file:///tmp/storybook" }), {
    code: "DOCS_STORYBOOK_URL",
  })
})
