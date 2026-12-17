import {
  defineCollection,
  defineConnection,
  defineTemplate,
  defineSourceView,
  files,
} from "@docs-sdk-dev/core/authoring"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { documentMarkdown } from "@docs-sdk-dev/core"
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
    'import {defineCollection, defineSourceView, files} from "@docs-sdk-dev/core/authoring"\n'
  const source = 'const handbook = files("content/handbook/*.md")\n'
  const build = async () => {
    const result = await buildSite(root)
    return JSON.parse(
      await readFile(join(root, result.directory, "manifest.json"), "utf8"),
    ) as Manifest
  }
  await file(
    "docs.config.ts",
    imports +
      source +
      'export default defineSourceView({id:"handbook", from:handbook, sortBy:"title"})',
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
  defineSourceView({id:"one",from:featured}), defineSourceView({id:"renamed",from:handbook,sortBy:"title"})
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

test("source-backed view types follow a collection even when discovery supplies its identity", () => {
  const source = files("content/handbook/*.md")
  const template = defineTemplate<{ title: string }>({
    sections: { name: ({ data }) => data.title },
  })
  const collection = defineCollection({ from: source, template })
  const view = defineSourceView({
    from: collection,
    sortBy: "title",
    where: { title: "Start", body: "" },
    link: ({ value }) => ({ href: "/start/", title: value.title }),
  })
  const connection = defineConnection({ repository: "demo/handbook" })
  const extension = defineExtension({
    id: "demo/handbook",
    version: "1.0.0",
    connections: [connection],
    sources: [source],
    collections: [collection],
    templates: [template],
    views: [view],
  })
  const configuration = defineConfig({
    extensions: [extension],
    collections: [collection],
    templates: [template],
    views: [view],
  })
  assert.equal(view.from, collection)
  assert.equal(configuration.templates?.[0], template)
  assert.equal(connection.repository, "demo/handbook")

  // @ts-expect-error The input records have no releaseDate.
  defineSourceView({ from: collection, sortBy: "releaseDate" })
  // @ts-expect-error A title filter accepts text.
  defineSourceView({ from: collection, where: { title: 5 } })

  assert.throws(() => view.resolve(new Map()), /Supply a view ID/)
  const linked = { ...view, id: "overview" }
  const resolved = linked.resolve(
    new Map([
      [collection, [{ id: "start", revision: "1", value: { title: "Start", body: "", meta: {} } }]],
    ]),
  )
  assert.equal(resolved.placement.id, "overview")
  assert.deepEqual(
    resolved.navigation.map(({ title }) => title),
    ["Start"],
  )
})

test("configured and discovered views share qualified colocated resources and template overrides", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/colocated-views-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function put(path: string, body: string) {
    const file = join(root, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, body)
  }
  async function compile() {
    const snapshot = await capture(root)
    const definition = await loadProject(root, snapshot)
    return { definition, documents: await project(snapshot, definition).compile() }
  }
  await put("package.json", '{"private":true,"type":"module"}')
  await put("release.txt", "Version 1 ships typed views.")
  await put(
    "content/releases/repository.connection.ts",
    `
    import { defineConnection } from "@docs-sdk-dev/core/authoring"
    export default defineConnection({ file: "release.txt" })
  `,
  )
  await put(
    "content/releases/notes.source.ts",
    `
    import { defineSource } from "@docs-sdk-dev/core/sources"
    import repository from "./repository.connection.js"
    export default defineSource({
      discover: () => [{ id: "v1", title: "Version 1", source: repository.file }],
      extract: async (record, context) => ({ notes: (await context.read(record.source)).text, tag: "stable" }),
    })
  `,
  )
  await put(
    "content/releases/card.template.ts",
    `
    import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    export default defineTemplate<{ notes: string }>({ sections: { notes: ({ data }) => data.notes } })
  `,
  )
  await put(
    "content/releases/table.collection.ts",
    `
    import { defineCollection } from "@docs-sdk-dev/core/authoring"
    import notes from "./notes.source.js"
    import card from "./card.template.js"
    export default defineCollection({ from: notes, template: card })
  `,
  )
  await put(
    "content/releases/catalog.view.ts",
    `
    import { defineSourceView } from "@docs-sdk-dev/core/authoring"
    import table from "./table.collection.js"
    export default defineSourceView({ from: table, where: { tag: "stable" }, route: "/release-catalog/" })
  `,
  )
  await put(
    "content/pages/views/releases/overview.page.ts",
    `
    export const meta = { id: "overview", title: "releases/overview" }
    export default { markdown: "Release overview." }
  `,
  )
  await put(
    "content/extensions/releases.extension.ts",
    `
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    import repository from "../releases/repository.connection.js"
    import notes from "../releases/notes.source.js"
    import cards from "../releases/card.template.js"
    import table from "../releases/table.collection.js"
    import catalog from "../releases/catalog.view.js"
    export default defineExtension({ id: "demo/releases", version: "1.0.0",
      connections: [repository], sources: [notes], templates: [cards], collections: [table], views: [catalog] })
  `,
  )

  const { definition, documents } = await compile()
  assert.equal(definition.connections?.get("releases/repository")?.id, "releases/repository")
  assert.deepEqual(documents.map(({ route }) => route).sort(), [
    "/release-catalog/",
    "/releases/table/v1/",
    "/views/releases/overview/",
  ])
  const item = documents.find(({ identity }) => identity.id === "v1")!
  assert.equal(item.template?.id, "releases/card")
  assert.match(documentMarkdown(item), /Version 1 ships typed views/)
  assert.match(
    documentMarkdown(documents.find(({ route }) => route === "/release-catalog/")!),
    /\(\/releases\/table\/v1\/\)/,
  )
  assert.ok(item.provenance.some(({ source }) => source === "content/releases/card.template.ts"))

  await put(
    "content/releases/custom.template.ts",
    `
    import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    export default defineTemplate({ sections: { notes: "Locally overridden." } })
  `,
  )
  await put(
    "docs.config.ts",
    `
    import { defineConfig } from "@docs-sdk-dev/site/config"
    import catalog from "./content/releases/catalog.view.js"
    import table from "./content/releases/table.collection.js"
    import card from "./content/releases/card.template.js"
    export default defineConfig({ views: [catalog, { id: "listed", from: table }], collections: [table], templates: [card],
      templateReplacements: [{ source: "content/releases/card.template.ts", id: "releases/card", use: "releases/custom" }] })
  `,
  )
  const { definition: configured, documents: changed } = await compile()
  assert.ok(configured.views?.some((view) => "id" in view && view.id === "listed"))
  assert.deepEqual(
    changed.map(({ route }) => route).sort(),
    documents.map(({ route }) => route).sort(),
  )
  assert.match(
    documentMarkdown(changed.find(({ identity }) => identity.id === "v1")!),
    /Locally overridden/,
  )
})

test("an authored view combines an independent source document with local content and follows source edits", async (t) => {
  const base = resolve(".docs-sdk")
  await mkdir(base, { recursive: true })
  const root = await mkdtemp(join(base, "composed-view-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await mkdir(join(root, "content/pages/views"), { recursive: true })
  const source = join(root, "content/pages/guide/button.md")
  await writeFile(source, "# Button\n\nOld documentation.")
  await writeFile(
    join(root, "content/pages/views/reference.page.ts"),
    `
    import { doc, include } from "@docs-sdk-dev/core/authoring"
    export const meta = { id:"manual", title:"Button manual", route:"/guides/reference/" }
    export default [include(doc("guide/button")), { markdown:"Local follow-up." }]`,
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
      `import { defineSource } from "@docs-sdk-dev/core/sources"

import {defineSourceView} from "@docs-sdk-dev/core/authoring"
const rows = [
  ["button","en","Button",["Controls","Widgets"],"https://example.org/button","yes"],
  ["button","fr","Bouton",["Commandes"],"/fr/reference/button/","yes"],
  ["intro","","Introduction",[],"https://example.org/start","yes"],
  ["legacy","","Legacy",["Legacy"],"https://example.org/legacy","yes"],
  ["legacy","fr","Retiré",["Historique"],"https://example.org/old","no"],
]
const from = defineSource({ sourceId:"reference", load: () => ({ records: rows.map(([id,locale,title,tags,href,active]) => {
  const dimensions=locale?{locale}:{}
  return {id,title,dimensions,data:{title,tags,href,active},document:{scope:"reference",id,title,dimensions,file:"docs.config.ts",parts:[{markdown:title}]}}
}) }) })
const browser=defineSourceView({id:"browser",title:"Component browser",route:${JSON.stringify(route)},from,where:{active:"yes"},sortBy:"title",groupBy:"tags",
  link:({value}) => ({href:value.href,title:value.title+" link"})})
export default {editions:{defaultLocale:"en",locales:["en","fr"]},urls:{editions:"values"},views:[browser],pages:[
  {id:"manual",scope:"views",file:"docs.config.ts",title:"manual",placementRoute:${JSON.stringify(route + "manual/")},dimensions:{locale:"fr"},parts:[{markdown:"Manuel"}]},
  {id:"manual",scope:"views",file:"docs.config.ts",title:"manual",placementRoute:${JSON.stringify(route + "manual/")},dimensions:{locale:"en"},parts:[{markdown:"Manual"}]}${extra}]}`,
    )
  async function publish() {
    const result = await buildSite(root)
    const site = join(root, result.directory)
    const manifest = JSON.parse(await readFile(join(site, "manifest.json"), "utf8")) as Manifest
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
    assert.equal(fr.title, "Component browser")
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
  await configure(
    secondPath,
    ',{id:"manual",scope:"views",title:"manual",file:"docs.config.ts",dimensions:{locale:"fr"},parts:[{markdown:"Duplicate"}]}',
  )
  await assert.rejects(publish(), /Duplicate identity or route/)
})
