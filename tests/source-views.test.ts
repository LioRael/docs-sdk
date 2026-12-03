import { defineCollection, defineView, files } from "@docs-sdk-dev/core/authoring"
import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { buildSite } from "../packages/cli/src/operations.ts"
import type { Manifest } from "@docs-sdk-dev/reader"

test("a direct Source View publishes authored pages once in stable identities across filtered placements", async (t) => {
  const base = resolve(".docs-sdk")
  await mkdir(base, { recursive: true })
  const root = await mkdtemp(join(base, "source-view-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function file(path: string, body: string) {
    await mkdir(dirname(join(root, path)), { recursive: true })
    await writeFile(join(root, path), body)
  }
  await file("content/handbook/start.md", "# Start\n\nFrom the original source.")
  await file("content/handbook/next.md", "# Next")
  const imports =
    'import {defineCollection, defineView, files} from "@docs-sdk-dev/core/authoring"\n'
  const source = 'const handbook = files("content/handbook/*.md")\n'
  const build = async () => {
    const result = await buildSite(root)
    return JSON.parse(
      await readFile(join(root, result.directory, "manifest.json"), "utf8"),
    ) as Manifest
  }
  await file(
    "docs.config.ts",
    imports + source + 'export default defineView({id:"handbook", from:handbook, sortBy:"title"})',
  )
  const first = await build()
  assert.equal(first.documents.length, 2)
  const original = first.documents.map((page) => page.key).sort()
  await file(
    "docs.config.ts",
    imports +
      source +
      `
const featured = defineCollection({id:"curated", scope:"content/handbook", from:handbook, where:{title:"Start"}})
export default {views:[
  defineView({id:"one",from:featured}), defineView({id:"renamed",from:handbook,sortBy:"title"})
]}`,
  )
  const second = await build()
  assert.deepEqual(second.documents.map((page) => page.key).sort(), original)
  const names = Object.fromEntries(
    second.navigationViews!.map((view) => [view.name, view.nodes.map((node) => node.title)]),
  )
  assert.deepEqual(names.one, ["Start"])
  assert.deepEqual(names.renamed, ["Next", "Start"])
})

test("source-backed view types follow the source and named collection record fields", () => {
  const source = files("content/handbook/*.md")
  const collection = defineCollection({ id: "handbook", from: source })
  const view = defineView({
    id: "overview",
    from: collection,
    sortBy: "title",
    where: { title: "Start" },
  })
  assert.equal(view.from, collection)
  // @ts-expect-error The input records have no releaseDate.
  defineView({ id: "wrong", from: source, sortBy: "releaseDate" })
})

test("an authored view combines an independent source document with local content and follows source edits", async (t) => {
  const base = resolve(".docs-sdk")
  await mkdir(base, { recursive: true })
  const root = await mkdtemp(join(base, "composed-view-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await mkdir(join(root, "content/views"), { recursive: true })
  const source = join(root, "content/pages/guide/button.md")
  await writeFile(source, "# Button\n\nOld documentation.")
  await writeFile(
    join(root, "content/views/reference.view.ts"),
    `
    import { defineView, doc, include } from "@docs-sdk-dev/core/authoring"
    export default defineView({ id:"manual", title:"Button manual", route:"/guides/reference/",
      content:[include(doc("guide/button")), { markdown:"Local follow-up." }] })`,
  )
  for (const text of ["Old documentation.", "Revised documentation."]) {
    await writeFile(source, "# Button\n\n" + text)
    const result = await buildSite(root)
    const site = join(root, result.directory)
    const md = await readFile(join(site, "content/guides/reference/index.md"), "utf8")
    assert.ok(md.includes(text) && md.indexOf(text) < md.indexOf("Local follow-up."))
    const html = await readFile(join(site, "guides/reference/index.html"), "utf8")
    assert.ok(html.includes(text) && html.includes("Local follow-up."))
  }
})

test("a routed query publishes grouped edition-specific links and preserves both view and source identities after a move", async (t) => {
  const root = await mkdtemp(resolve(".docs-sdk/query-editions-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const { createReader } = await import("@docs-sdk-dev/reader")
  const config = join(root, "docs.config.ts")
  const configure = (route: string, extra = "") =>
    writeFile(
      config,
      `
import {defineView} from "@docs-sdk-dev/core/authoring"
const rows = [
  ["button","en","Button",["Controls","Widgets"],"https://example.org/button","yes"],
  ["button","fr","Bouton",["Commandes"],"/fr/reference/button/","yes"],
  ["intro","","Introduction",[],"https://example.org/start","yes"],
  ["legacy","","Legacy",["Legacy"],"https://example.org/legacy","yes"],
  ["legacy","fr","Retiré",["Historique"],"https://example.org/old","no"],
]
const from = Object.assign(() => rows.map(([id,locale,title,tags,href,active]) => {
  const dimensions=locale?{locale}:{}
  return {id,title,dimensions,data:{title,tags,href,active},document:{scope:"reference",id,title,dimensions,file:"docs.config.ts",parts:[{markdown:title}]}}
}), {sourceId:"reference"})
const browser=defineView({id:"browser",route:${JSON.stringify(route)},from,where:{active:"yes"},sortBy:"title",groupBy:"tags",
  link:({value}) => ({href:value.href,title:value.title+" link"})})
export default {editions:{defaultLocale:"en",locales:["en","fr"]},urls:{editions:"values"},views:[browser,
  defineView({id:"manual",route:${JSON.stringify(route + "manual/")},dimensions:{locale:"fr"},content:[{markdown:"Manuel"}]}),
  defineView({id:"manual",route:${JSON.stringify(route + "manual/")},dimensions:{locale:"en"},content:[{markdown:"Manual"}]})${extra}]}`,
    )
  async function publish() {
    const result = await buildSite(root)
    const site = join(root, result.directory)
    const manifest: Manifest = JSON.parse(await readFile(join(site, "manifest.json"), "utf8"))
    const files = await Promise.all(
      manifest.documents
        .filter((page) => page.identity.scope === "views")
        .map(
          async (page) =>
            [page.route, await readFile(join(site, page.route, "index.html"), "utf8")] as const,
        ),
    )
    const en = manifest.documents.find(
      (page) => page.identity.id === "manual" && page.identity.dimensions.locale === "en",
    )!
    const alias = await readFile(join(site, en.route.slice(3), "index.html"), "utf8")
    assert.ok(alias.includes(en.route))
    return {
      site,
      manifest,
      html: new Map(files),
      reader: createReader(manifest, (path) => readFile(join(site, path), "utf8")),
    }
  }
  await configure("/catalog/")
  const first = await publish()
  const secondPath = "/catalogues/components/"
  await configure(secondPath)
  const second = await publish()
  assert.deepEqual(
    second.manifest.documents.map((page) => page.key).sort(),
    first.manifest.documents.map((page) => page.key).sort(),
  )
  for (const [site, placement] of [
    [first, "/catalog/"],
    [second, secondPath],
  ] as const) {
    const fr = site.manifest.documents.find(
      (page) => page.identity.id === "browser" && page.identity.dimensions.locale === "fr",
    )!
    assert.equal(fr.identity.scope, "views")
    assert.equal(fr.route, "/fr" + placement)
    const html = site.html.get(fr.route)!
    assert.ok(
      html.includes("Commandes") &&
        html.includes("Bouton link") &&
        html.includes("/fr/reference/button/"),
    )
    assert.ok(!html.includes("Retiré link") && !html.includes("Legacy link"))
    const source = site.manifest.documents.find(
      (page) =>
        page.identity.scope === "reference" &&
        page.identity.id === "button" &&
        page.identity.dimensions.locale === "fr",
    )!
    const state = site.reader.navigation(source.identity, "browser")!
    assert.deepEqual(
      state.breadcrumbs.map((node) => node.title),
      ["Commandes", "Bouton link"],
    )
    assert.equal(state.current?.route, source.route)
    const en = site.manifest.navigationViews!.find(
      (view) => view.name === "browser" && view.context.locale === "en",
    )!
    assert.deepEqual(
      en.nodes.map((node) => node.title),
      ["Controls", "Widgets", "Legacy", "Introduction link"],
    )
    assert.equal(en.nodes[0]!.children![0]!.route, "https://example.org/button")
    assert.ok(site.html.get("/fr" + placement + "manual/")!.includes("Manuel"))
    assert.equal(
      site.manifest.documents.filter(
        (page) => page.identity.scope === "views" && page.identity.id === "manual",
      ).length,
      2,
    )
  }
  await configure("/reference/button/")
  await assert.rejects(publish(), /Duplicate identity or route/)
  await configure(secondPath, ',defineView({id:"manual",dimensions:{locale:"fr"},content:[]})')
  await assert.rejects(publish(), /Duplicate view manual/)
})
