import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises"
import { resolve } from "node:path"
import {
  compileNavigationViews,
  pageOutline,
  createManifest,
  buildSearchIndex,
  defineNavigation,
  nav,
  sectionMarkdown,
  documentMarkdown,
  type Document,
  type NavigationDefinition,
} from "@docs-sdk-dev/core"
import { createSearch } from "@docs-sdk-dev/reader/search"
import { content, projectContent } from "@docs-sdk-dev/core/content"
import {
  createReader,
  doc,
  documentKey,
  navigationPath,
  semanticOutline,
  outlineTree,
  type SemanticIndex,
} from "@docs-sdk-dev/reader"
import { anchoredMarkdown } from "@docs-sdk-dev/web/document"
import { buildSite } from "../packages/cli/src/operations.ts"
import { productNavigation } from "@docs-sdk-dev/web/navigation"

function page(id: string, locale: string, version = "v1"): Document {
  const identity = { scope: "guide", id, dimensions: { locale, version } }
  return {
    identity,
    key: documentKey(identity),
    route: "/manual/" + version + "/" + locale + "/" + id + "/",
    title: id,
    binding: "commands",
    mode: "template",
    provenance: [],
    omitted: [],
    sections: [{ id: "usage", title: "Usage", artifacts: [] }],
  }
}

test("named views resolve collections, semantic queries and repeated placements under an exact edition", () => {
  const en = page("intro", "en"),
    fr = page("intro", "fr"),
    other = page("next", "en"),
    latest = page("intro", "fr", "v2")
  const pages = [en, fr, other, latest]
  fr.references = [{ object: "api:legacy" }]
  const index: SemanticIndex = {
    schemaVersion: 1,
    relations: [],
    entities: [
      {
        id: "api:legacy",
        type: "api",
        variants: [
          {
            variantId: "api:legacy@locale=fr",
            context: { locale: "fr" },
            revision: "r1",
            provenance: [],
            data: { deprecated: true },
          },
        ],
      },
    ],
  }
  const sidebar = defineNavigation([
    nav.group("Start", [nav.document(doc("guide/intro")), nav.section("guide/next", "usage")]),
    nav.group("All", [nav.collection("commands")]),
    nav.group(
      { en: "Legacy", fr: "Ancien" },
      [nav.query({ type: "api", where: { deprecated: true } })],
      { id: "legacy" },
    ),
  ])
  const manifest = createManifest(pages, "rev")
  manifest.navigationViews = compileNavigationViews(
    { sidebar, header: [nav.link("News", "https://example.test/")] },
    pages,
    index,
  )
  const reader = createReader(JSON.parse(JSON.stringify(manifest)), async () => "")
  const state = reader.navigation(fr.identity)!
  assert.equal(state.current?.route, fr.route)
  assert.deepEqual(
    state.breadcrumbs.map((node) => node.title),
    ["Start", "intro"],
  )
  assert.equal(state.next?.route, fr.route)
  assert.equal(state.view.nodes[0]?.children?.length, 1)
  const legacy = state.view.nodes[2]!
  assert.equal(legacy.title, "Ancien")
  assert.deepEqual(state.view.reads, [{ variant: "api:legacy@locale=fr", revision: "r1" }])
  assert.deepEqual(
    reader
      .navigation(fr.identity, "sidebar", legacy.children![0]!.id)
      ?.breadcrumbs.map((node) => node.title),
    ["Ancien", "intro"],
  )
  assert.equal(reader.navigation(latest.identity)?.current?.route, latest.route)
  assert.equal(reader.navigation(en.identity)?.view.nodes[2]?.children?.length, 0)
  assert.equal(reader.navigation(en.identity)?.next?.route, other.route + "#usage")
  assert.equal(
    reader.navigation(fr.identity, "header")?.view.nodes[0]?.route,
    "https://example.test/",
  )
  assert.throws(() => navigationPath(state.view, fr.key, "absent"), {
    code: "DOCS_NAVIGATION_PLACEMENT",
  })
  const cyclic: NavigationDefinition[] = []
  cyclic.push(nav.group("Loop", cyclic))
  for (const nodes of [
    cyclic,
    [nav.document("guide/absent")],
    [nav.document("guide/intro"), nav.document("guide/intro")],
  ]) {
    assert.throws(() => compileNavigationViews({ sidebar: nodes }, pages, index), {
      code: "DOCS_NAVIGATION_INVALID",
    })
  }
})

test("product chrome derives its links and sidebar from the localized placement path", () => {
  const site = page("start", "fr")
  const sdk = page("sdk", "fr")
  const sdkGuide = page("reader", "fr")
  const skipped = page("private", "en")
  const products = [
    nav.group(
      "Docs Site",
      [
        nav.group("Overview", [nav.document("guide/start")], { role: "section" }),
        nav.group("Unavailable", [nav.document("guide/private")], { role: "section" }),
      ],
      { id: "site", role: "product", description: { en: "Publish a site", fr: "Publier un site" } },
    ),
    nav.group(
      "Docs SDK",
      [
        nav.group(
          "Overview",
          [
            nav.group("Start", [nav.document("guide/sdk")]),
            nav.group("Reader", [nav.document("guide/reader")]),
          ],
          { role: "section" },
        ),
      ],
      { id: "sdk", role: "product" },
    ),
  ]
  const views = compileNavigationViews({ products }, [site, sdk, sdkGuide, skipped], {
    schemaVersion: 1,
    entities: [],
    relations: [],
  })
  const view = views.find(({ context }) => context.locale === "fr")!
  const active = productNavigation(view, sdkGuide.key)!
  assert.equal(active.prefix, "Docs")
  assert.equal(active.products[0]?.description, "Publier un site")
  assert.equal(active.product.title, "Docs SDK")
  assert.deepEqual(
    active.state.nodes.map((node) => node.title),
    ["Start", "Reader"],
  )
  assert.equal(active.state.previous?.route, sdk.route)
  assert.equal(
    active.products.find((product) => product.id === active.product.id)?.route,
    sdk.route,
  )
  const fallback = productNavigation(view, "unknown-document")!
  assert.equal(fallback.product.title, "Docs Site")
  assert.deepEqual(
    fallback.sections.map(({ route }) => route),
    [site.route],
  )
})

test("zero-config Reader uses the same localized directory and edition routes as Site", () => {
  const en = page("intro", "en"),
    fr = page("intro", "fr"),
    other = page("next", "en")
  const manifest = createManifest([en, fr, other], "rev")
  manifest.navigationTitles = { guide: { en: "Manual", fr: "Manuel" } }
  const reader = createReader(manifest, async () => "")
  const state = reader.navigation(fr.identity)!
  assert.deepEqual(
    state.breadcrumbs.map((node) => node.title),
    ["Manuel", "intro"],
  )
  assert.equal(state.current?.route, fr.route)
  assert.equal(state.next?.route, other.route)
  assert.equal(reader.navigation(en.identity)?.current?.id, state.current?.id)
  assert.equal(reader.navigation(fr.identity, "undeclared"), undefined)
})

test("custom outline contributions decorate real anchors, preserve levels, and resolve independent filtered views", () => {
  const entry = page("custom", "en")
  entry.sections[0]!.artifacts.push({
    markdown: "",
    html: "",
    provenance: [{ source: "vendor/recipe.json" }],
    headings: [
      { id: "prepare", text: "Prepare", depth: 3 },
      { id: "prepare-1", text: "Prepare", depth: 6 },
    ],
    outline: [
      { anchor: "usage", kind: "recipe", reference: "recipe:prepare" },
      { anchor: "prepare-1", kind: "step", text: "Fermentation" },
    ],
  })
  const items = semanticOutline(entry)
  const compact = [
    { anchor: "usage", text: "Usage", level: 1 },
    { anchor: "prepare", text: "Prepare", level: 2 },
  ]
  assert.deepEqual(pageOutline(entry), compact)
  entry.sections[0]!.artifacts[0]!.outline = [
    ...entry.sections[0]!.artifacts[0]!.outline!,
    { anchor: "prepare", kind: "step", text: "Field: Prepare" },
  ]
  for (const document of [entry, createManifest([entry], "rev").documents[0]!]) {
    assert.deepEqual(pageOutline(document), [compact[0], { ...compact[1], text: "Field: Prepare" }])
  }
  assert.deepEqual(
    items.map((item) => [item.anchor, item.kind, item.level, item.parent]),
    [
      ["usage", "recipe", 2, undefined],
      ["prepare", "heading", 3, "usage"],
      ["prepare-1", "step", 6, "prepare"],
    ],
  )
  assert.deepEqual(
    semanticOutline(entry, { include: ["step"], depth: [3, 6] }).map((item) => [
      item.anchor,
      item.parent,
    ]),
    [
      ["prepare", undefined],
      ["prepare-1", "prepare"],
    ],
  )
  entry.sections[0]!.artifacts[0]!.outline = [
    { anchor: "prepare-1", kind: "step", text: "Fermentation", parent: "usage" },
  ]
  assert.equal(semanticOutline(entry).at(-1)?.parent, "usage")
  const hit = createSearch(buildSearchIndex([entry])).query("fermentation").results[0]!
  assert.equal(hit.route, entry.route + "#prepare-1")
  entry.sections[0]!.artifacts[0]!.outline = [{ anchor: "missing", kind: "step" }]
  assert.throws(() => semanticOutline(entry), { code: "DOCS_OUTLINE_INVALID" })
})

test("a project publishes the selected sidebar and full outline to no-script HTML and an independent reader", async (t) => {
  const base = resolve(".docs-sdk")
  await mkdir(base, { recursive: true })
  const root = await mkdtemp(resolve(base, "nav-views-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    resolve(root, "content/pages/guide/start.md"),
    "# Start\n\n## Install\n\n### Verify\n\n###### Deep\n\nExpected text.",
  )
  await writeFile(
    resolve(root, "docs.config.ts"),
    `
    import { defineNavigation, nav } from "@docs-sdk-dev/core"
import { defineOutline } from "@docs-sdk-dev/reader"
    export default { extensions: [{ id: "site-nav", version: "1", navigation: { transform(tree) { return [...tree, nav.link("Support", "https://example.test/support")] } } }], site: { outline: defineOutline({ groupBy: "kind" }), navigation: {
      views: { sidebar: defineNavigation([nav.group("Handbook", [nav.document("guide/start")])]) }
    } } }
  `,
  )
  await mkdir(resolve(root, "site"))
  await writeFile(
    resolve(root, "site/theme.tsx"),
    `
    export default {
      Sidebar: props => <aside data-active-view={props.navigation.views.sidebar.name}>{props.children}</aside>,
      renderers: { heading: { variants: { 6: props => <h6 data-custom-heading="" id={props.node.anchor}>{props.children}</h6> } } },
    }
  `,
  )
  await buildSite(root)
  const files = resolve(root, "dist/site")
  const reader = createReader(
    JSON.parse(await readFile(resolve(files, "manifest.json"), "utf8")),
    (path) => readFile(resolve(files, path), "utf8"),
  )
  const identity = doc("guide/start")
  assert.equal(reader.navigation(identity)?.breadcrumbs[0]?.title, "Handbook")
  const outline = reader.outline(identity)!
  assert.deepEqual(
    outline.map((item) => item.level),
    [2, 3, 6],
  )
  const deep = outline.at(-1)!
  assert.match((await reader.read(identity, deep.section, deep.anchor))!.markdown, /Expected text/)
  const html = await readFile(resolve(files, "guide/start/index.html"), "utf8")
  assert.match(html, /https:\/\/example\.test\/support/)
  assert.match(
    html.match(/<aside[^>]*data-active-view[^>]*>/)?.[0] ?? "",
    /data-active-view="sidebar"/,
  )
  assert.match(html.match(/<h6[^>]*>/)?.[0] ?? "", /data-custom-heading(?:[ =>])/)
  assert.match(html, /<summary[^>]*>Handbook<\/summary>/)
  assert.ok(html.includes('href="#' + deep.anchor + '"'))
  assert.ok(html.includes('id="' + deep.anchor + '"'))
  assert.match(html, /<span>heading<\/span><ul/)
})

test("extensions transform navigation in dependency order for each edition with attributed validation errors", async () => {
  const { createRegistry, defineExtension } = await import("@docs-sdk-dev/core/extensions")
  const base = defineExtension({
    id: "base",
    version: "1",
    navigation: {
      transform(tree, context) {
        assert.equal(context.view, "sidebar")
        return [...tree, nav.link(context.dimensions.locale!, "https://example.com")]
      },
    },
  })
  const nested = defineExtension({
    id: "nested",
    version: "2",
    extends: [base],
    navigation: {
      transform(tree) {
        return [nav.group("Contributed", tree)]
      },
    },
  })
  const registry = createRegistry({ extensions: [nested, base] })
  const definitions = { sidebar: [nav.document("guide/intro")] }
  const docs = [page("intro", "en"), page("intro", "fr")]
  const index: SemanticIndex = { schemaVersion: 1, relations: [], entities: [] }
  const views = compileNavigationViews(definitions, docs, index, registry.ordered)
  assert.deepEqual(
    views.map((view) => view.nodes[0]?.children?.map((node) => node.title)),
    [
      ["intro", "en"],
      ["intro", "fr"],
    ],
  )
  assert.equal(definitions.sidebar.length, 1)
  assert.throws(
    () =>
      compileNavigationViews(definitions, docs, index, [
        { id: "broken", navigation: { transform: () => [nav.document("bad/missing")] } },
      ]),
    (error: { code: string; location: { source: string } }) =>
      error.code === "DOCS_NAVIGATION_TRANSFORM" && error.location.source === "broken",
  )
})

test("structured outline anchors keep exact order and excerpts across mounted projection artifacts", async () => {
  const document = page("contributions", "en")
  const section = document.sections[0]!
  section.artifacts = [
    {
      ...projectContent(
        {
          schemaVersion: 1,
          blocks: [
            content.heading("Parent", 3),
            {
              ...content.paragraph(content.link("/manual/", "Inspection")),
              outline: {
                anchor: "report",
                kind: "observation",
                text: "Inspection report",
                level: 4,
              },
            },
          ],
        },
        { renderPlan: true },
      ),
      provenance: [],
    },
    {
      ...projectContent(
        {
          schemaVersion: 1,
          blocks: [
            {
              ...content.code("recorded", "text"),
              outline: { anchor: "verified", kind: "verification", text: "Verification", level: 5 },
            },
            content.heading("Nested heading", 6),
          ],
        },
        { renderPlan: true },
      ),
      provenance: [],
    },
  ]
  assert.equal(
    section.artifacts[1]?.renderPlan?.find((node) => node.kind === "codeBlock")?.anchor,
    "verified",
  )
  const project = (text: string) => text.replaceAll("(/manual/", "(/base/manual/")
  const manifest = createManifest([document], "rev", project)
  const whole = project(documentMarkdown(document))
  const parts = anchoredMarkdown(manifest.documents[0]!, whole)
  assert.equal(parts.map(({ text }) => text).join(""), whole)
  for (const [anchor, begins] of [
    ["usage", "## Usage"],
    ["parent", "### Parent"],
    ["report", "[Inspection](/base/manual/)"],
    ["verified", "```text"],
  ]) {
    const marker = parts.find(({ anchors }) => anchors.includes(anchor!))!
    assert.ok(whole.startsWith(begins!, marker.offset), anchor)
  }
  const reader = createReader(manifest, async () => project(sectionMarkdown(section)))
  const outline = reader.outline(document.identity)!
  assert.deepEqual(
    outline.map(({ anchor, parent }) => [anchor, parent]),
    [
      ["usage", undefined],
      ["parent", "usage"],
      ["report", "parent"],
      ["verified", "report"],
      ["nested-heading", "verified"],
    ],
  )
  assert.deepEqual(
    outlineTree(
      reader.outline(document.identity, {
        mode: "compact",
        include: ["observation", "verification"],
      })!,
    ).map(({ entry, children }) => [entry.anchor, children.map((branch) => branch.entry.anchor)]),
    [["report", ["verified"]]],
  )
  assert.equal(
    (await reader.read(document.identity, section.id, section.id))?.markdown,
    project(sectionMarkdown(section)),
  )
  assert.equal(
    (await reader.read(document.identity, section.id, "report"))?.markdown,
    "[Inspection](/base/manual/)\n",
  )
  assert.equal(
    (await reader.read(document.identity, section.id, "verified"))?.markdown,
    "```text\nrecorded\n```\n",
  )
  assert.equal(
    createSearch(buildSearchIndex([document])).query("verification").results[0]?.route,
    document.route + "#verified",
  )
  assert.throws(
    () =>
      projectContent({
        schemaVersion: 1,
        blocks: [
          content.heading("Duplicate"),
          {
            ...content.paragraph("Body"),
            outline: { anchor: "duplicate", kind: "body", text: "Body" },
          },
        ],
      }),
    { code: "DOCS_OUTLINE_INVALID" },
  )
})

test("anchored document placements resolve the heading in each edition", () => {
  const editions = [
    ["en", "Install"],
    ["fr", "Installer"],
  ].map(([locale, text]) => {
    const value = page("intro", locale!)
    value.sections = [
      {
        id: "body",
        title: locale === "fr" ? "Corps" : "Body",
        artifacts: [
          {
            markdown: "## " + text,
            html: "",
            provenance: [],
            headings: [{ id: "install", text: text!, depth: 2 }],
          },
        ],
      },
    ]
    return value
  })
  const [en, fr] = editions as [Document, Document]
  const index: SemanticIndex = { schemaVersion: 1, relations: [], entities: [] }
  const sidebar = [
    nav.document("guide/intro#install"),
    nav.document("guide/intro#install", { id: "named", title: { en: "Setup", fr: "Réglage" } }),
    nav.link("Fixed", en.route + "#install"),
    nav.document("guide/intro#body"),
  ]
  const views = compileNavigationViews({ sidebar }, editions, index)
  const nodes = (locale: string) =>
    views
      .find((view) => view.context.locale === locale)!
      .nodes.map(({ title, route, document }) => ({ title, route, document }))
  assert.deepEqual(nodes("fr"), [
    { title: "Installer", route: fr.route + "#install", document: fr.key },
    { title: "Réglage", route: fr.route + "#install", document: fr.key },
    { title: "Fixed", route: en.route + "#install", document: en.key },
    { title: "Corps", route: fr.route + "#body", document: fr.key },
  ])
  assert.deepEqual(nodes("en")[0], {
    title: "Install",
    route: en.route + "#install",
    document: en.key,
  })
  assert.equal(views.find((view) => view.context.locale === "fr")!.nodes[3]!.kind, "section")
  fr.sections[0]!.artifacts[0]!.headings = [{ id: "installer", text: "Installer", depth: 2 }]
  assert.throws(() => compileNavigationViews({ sidebar }, editions, index), {
    code: "DOCS_NAVIGATION_INVALID",
    message: /Unknown anchor #install on \/manual\/v1\/fr\/intro\//,
  })
  assert.throws(
    () =>
      compileNavigationViews(
        {
          sidebar: [
            { kind: "document", ref: doc("guide/intro", { section: "body" }), anchor: "install" },
          ],
        },
        editions,
        index,
      ),
    { code: "DOCS_NAVIGATION_INVALID" },
  )
})
