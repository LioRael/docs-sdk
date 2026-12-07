import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import test from "node:test"
import {
  compileNavigationViews,
  defineNavigation,
  nav,
  type NavigationDefinition,
} from "@docs-sdk-dev/core"
import { createReader, documentKey } from "@docs-sdk-dev/reader"
import { compileWebPublication } from "@docs-sdk-dev/node/internal/web-build"
import { capture, loadProject } from "../packages/node/src/project.ts"
import { diagnose } from "../packages/cli/src/diagnostics.ts"

async function fixture() {
  const base = resolve(".docs-sdk")
  await mkdir(base, { recursive: true })
  const root = await mkdtemp(resolve(base, "navigation-discovery-"))
  return {
    root,
    async put(file: string, text: string) {
      const path = resolve(root, file)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, text)
    },
  }
}

test("a project can add a discovered navigation view without adding config", async (t) => {
  const { root, put } = await fixture()
  t.after(() => rm(root, { recursive: true, force: true }))
  await put("content/guide/start.md", "# Start\n\nStart here.")
  await put("content/navigation/overview.md", "# Navigation handbook")
  const before = await compileWebPublication(root)
  assert.equal(before.manifest.navigationViews, undefined)
  assert.deepEqual(before.manifest.documents.map(({ route }) => route).sort(), [
    "/guide/start/",
    "/navigation/overview/",
  ])

  await put(
    "content/navigation/sidebar.navigation.ts",
    `
    import { defineNavigation, nav } from "@docs-sdk-dev/core"
    export default defineNavigation([nav.directory("guide")])
  `,
  )
  const after = await compileWebPublication(root)
  assert.deepEqual(after.manifest.documents, before.manifest.documents)
  assert.equal(after.manifest.navigationViews?.[0]?.name, "sidebar")
  assert.equal(after.manifest.navigationViews?.[0]?.nodes[0]?.children?.[0]?.route, "/guide/start/")
})

test("directory and document navigation files select the same public sidebar across the publication and Reader", async (t) => {
  const { root, put } = await fixture()
  t.after(() => rm(root, { recursive: true, force: true }))
  await Promise.all([
    put("content/pages/guide/index.md", "# Guide"),
    put("content/pages/guide/learn/start.md", "# Start"),
    put(
      "content/pages/guide/learn/disabled.md",
      "---\npresentation: {sidebar: false}\n---\n# Disabled",
    ),
    put("content/pages/other/index.md", "# Other"),
    put(
      "content/pages/guide/navigation.json",
      JSON.stringify([
        {
          kind: "directory",
          path: "guide",
          title: "Local guide",
          index: "guide/index",
          icon: "book",
          defaultOpen: true,
          children: [{ kind: "separator", label: "In this guide" }, { kind: "auto" }],
          flatten: true,
          exclude: ["learn/disabled"],
        },
      ]),
    ),
    put(
      "content/pages/guide/index.navigation.ts",
      `
      import { defineNavigation, nav } from "@docs-sdk-dev/core"
      export default defineNavigation([nav.link("Page menu", "https://example.com/")])
    `,
    ),
    put(
      "content/pages/guide/learn/navigation.ts",
      `
      import { defineNavigation, nav } from "@docs-sdk-dev/core"
      export default defineNavigation([nav.document("guide/learn/start", {title: "Learn menu"})])
    `,
    ),
  ])
  const { manifest } = await compileWebPublication(root)
  const reader = createReader(manifest, async () => "")
  const page = (scope: string, id: string) =>
    manifest.documents.find(
      (document) => document.identity.scope === scope && document.identity.id === id,
    )!
  assert.equal(
    reader.navigation(page("guide", "index").identity)?.view.nodes[0]?.title,
    "Page menu",
  )
  assert.equal(
    reader.navigation(page("guide/learn", "start").identity)?.view.nodes[0]?.title,
    "Learn menu",
  )
  const directory = reader.navigation(page("guide", "index").identity, "guide/navigation")?.view
    .nodes[0]
  assert.equal(directory?.title, "Local guide")
  assert.equal(directory?.icon, "book")
  assert.equal(directory?.defaultOpen, true)
  assert.deepEqual(
    directory?.children?.map(({ title, route }) => [title, route]),
    [
      ["Guide", page("guide", "index").route],
      ["In this guide", undefined],
      ["Start", "/guide/learn/start/"],
    ],
  )
  assert.equal(reader.navigation(page("guide/learn", "disabled").identity), undefined)
  assert.ok(reader.navigation(page("other", "index").identity))
  await put("content/pages/guide/navigation.ts", "export default []")
  await assert.rejects(compileWebPublication(root), /Duplicate navigation view guide\/navigation/)
})

test("discovered navigation composes physical folders, generated pages, variants and metadata order", async (t) => {
  const { root, put } = await fixture()
  t.after(() => rm(root, { recursive: true, force: true }))
  const navigation = "content/navigation/handbook.navigation.ts"
  const configuration = `
    import { defineConfig } from "@docs-sdk-dev/node/config"
    export default defineConfig({
      dimensions: { language: { role: "locale", values: ["en", "fr"], default: "en" } },
      pages: [{
        scope: "components/inputs",
        id: "generated",
        title: "Generated",
        file: "docs.config.ts",
        parts: [{ markdown: "Generated text." }],
      }]
    })
  `
  await Promise.all([
    put("docs.config.ts", configuration),
    put(
      navigation,
      `
      import { defineNavigation, nav } from "@docs-sdk-dev/core"
      export default defineNavigation([
        nav.directory("components", {
          role: "section",
          children: [
            nav.group({ en: "Start", fr: "Démarrer" }, [nav.document("components/index")], { id: "start" }),
            nav.auto(),
          ],
        }),
      ])
    `,
    ),
    put(
      "content/pages/components/_meta.ts",
      `
      import { defineMeta, nav } from "@docs-sdk-dev/core"
      export default defineMeta({
        title: { en: "Components", fr: "Composants" },
        pages: ["index", "inputs", nav.auto({ sort: "path" }), "summary"],
      })
    `,
    ),
    put(
      "content/pages/components/inputs/_meta.json",
      JSON.stringify({
        title: { en: "Inputs", fr: "Champs" },
        pages: ["button", "..."],
      }),
    ),
    put("content/pages/components/index.md", "# Overview\n\nOverview text."),
    put("content/pages/components/summary.md", "# Summary\n\nSummary text."),
    put(
      "content/pages/components/other.md",
      "---\nscope: alternate\n---\n# Another\n\nAnother text.",
    ),
    put("content/pages/components/@language=fr/index.md", "# Introduction\n\nTexte français."),
    put(
      "content/pages/components/inputs/button.md",
      "---\ndimensions:\n  language: en\n---\n# Button\n\nButton text.",
    ),
    put("content/pages/components/inputs/internals/hidden.md", "# Hidden\n\nHidden text."),
    put(
      "content/pages/components/inputs/internals/_meta.json",
      JSON.stringify({ defaults: { navigation: { hidden: true } } }),
    ),
  ])

  async function inspect() {
    const publication = await compileWebPublication(root)
    return publication.manifest.navigationViews!
  }
  const views = await inspect()
  const english = views.find(({ context }) => context.language === "en")?.nodes[0]!
  assert.equal(english.id, "handbook/components")
  assert.equal(english.kind, "section")
  assert.deepEqual(
    english.children?.map(({ title }) => title),
    ["Start", "Inputs", "Another", "Summary"],
  )
  assert.deepEqual(
    english.children?.[0]?.children?.map(({ title }) => title),
    ["Overview"],
  )
  assert.deepEqual(
    english.children?.[1]?.children?.map(({ title }) => title),
    ["Button", "Generated"],
  )
  assert.equal(
    english.children?.[2]?.document,
    documentKey({ scope: "alternate", id: "other", dimensions: {} }),
  )
  const french = views.find(({ context }) => context.language === "fr")?.nodes[0]!
  assert.equal(french.id, english.id)
  assert.equal(french.title, "Composants")
  assert.deepEqual(
    french.children?.map(({ title }) => title),
    ["Démarrer", "Champs", "Another", "Summary"],
  )
  assert.deepEqual(
    french.children?.[0]?.children?.map(({ title }) => title),
    ["Introduction"],
  )
  assert.deepEqual(
    french.children?.[1]?.children?.map(({ title }) => title),
    ["Generated"],
  )

  await put("content/pages/components/inputs/text.md", "# Text\n\nText input.")
  const updated = await inspect()
  assert.deepEqual(
    updated
      .find(({ context }) => context.language === "en")
      ?.nodes[0]?.children?.[1]?.children?.map(({ title }) => title),
    ["Button", "Generated", "Text"],
  )
  const definition = await loadProject(root, await capture(root))
  assert.ok(
    definition
      .resourceOrigins?.()
      .some(
        ({ file, kind, id }) => kind === "navigation" && id === "handbook" && file === navigation,
      ),
  )
})

test("navigation resources support custom roots, explicit overrides and extension contributions", async (t) => {
  const { root, put } = await fixture()
  t.after(() => rm(root, { recursive: true, force: true }))
  const module = (label: string) => `
    import { defineNavigation, nav } from "@docs-sdk-dev/core"
    export default defineNavigation([nav.directory("guide", { title: ${JSON.stringify(label)} })])
  `
  await Promise.all([
    put(
      "docs.config.ts",
      `
      import { nav } from "@docs-sdk-dev/core"
      export default {
        resourceDiscovery: { roots: ["resources"] },
        site: { navigation: { views: { explicit: [nav.directory("guide", { title: "Configured" })] } } },
      }
    `,
    ),
    put("content/pages/guide/start.md", "# Start\n\nStart here."),
    put("resources/navigation/handbook.navigation.ts", module("Local")),
    put("resources/navigation/explicit.navigation.ts", module("Implicit")),
    put(
      "resources/extensions/agency.extension.ts",
      `
      import { nav } from "@docs-sdk-dev/core"
      import { defineExtension } from "@docs-sdk-dev/core/extensions"
      export default defineExtension({
        id: "agency", version: "1.0.0",
        navigation: { views: {
          handbook: [nav.directory("guide", { title: "Extension handbook" })],
          support: [nav.directory("guide", { title: "Support" })],
        } },
      })
    `,
    ),
  ])
  const titles = async () =>
    Object.fromEntries(
      (await compileWebPublication(root)).manifest.navigationViews!.map(({ name, nodes }) => [
        name,
        nodes[0]?.title,
      ]),
    )
  assert.deepEqual(await titles(), {
    handbook: "Local",
    explicit: "Configured",
    support: "Support",
  })
  await rm(resolve(root, "resources/navigation/handbook.navigation.ts"))
  assert.deepEqual(await titles(), {
    handbook: "Extension handbook",
    explicit: "Configured",
    support: "Support",
  })
  await put("resources/navigation/explicit.navigation.mts", module("Duplicate"))
  await assert.rejects(titles, { code: "DOCS_PROJECT_INVALID" })
  await rm(resolve(root, "resources/navigation/explicit.navigation.mts"))
  await put(
    "resources/navigation/broken.navigation.ts",
    `
    import { nav } from "@docs-sdk-dev/core"
    export default [nav.directory("absent")]
  `,
  )
  const report = await diagnose(root)
  assert.equal(report.status, "fail")
  assert.ok(
    report.diagnostics.some(
      ({ code, location }) =>
        code === "DOCS_NAVIGATION_INVALID" &&
        location?.source === "resources/navigation/broken.navigation.ts",
    ),
  )

  await put(
    "resources/navigation/broken.navigation.ts",
    `
    import { nav } from "@docs-sdk-dev/core"
    const nodes = []
    nodes.push(nav.directory("guide", { children: nodes }))
    export default nodes
  `,
  )
  const cycle = await diagnose(root)
  assert.ok(
    cycle.diagnostics.some(
      ({ code, location, message }) =>
        code === "DOCS_NAVIGATION_INVALID" &&
        location?.source === "resources/navigation/broken.navigation.ts" &&
        message.includes("Cycle"),
    ),
  )
  await rm(resolve(root, "resources/navigation/broken.navigation.ts"))
  const invalid = "resources/navigation/broken.navigation.mjs"
  await put(invalid, 'export default [{ kind: "directory", path: "guide", children: "invalid" }]')
  const malformed = await diagnose(root)
  assert.ok(
    malformed.diagnostics.some(
      ({ code, location, message }) =>
        code === "DOCS_NAVIGATION_INVALID" &&
        location?.source === invalid &&
        message.includes("directory children"),
    ),
  )
})

test("directory definitions report repeated automatic segments and cyclic composition", () => {
  const entries: NavigationDefinition[] = []
  entries.push(nav.directory(".", { children: entries }))
  const document = {
    key: "document:guide/start",
    identity: { scope: "guide", id: "start", dimensions: {} },
    route: "/guide/start/",
    title: "Start",
    mode: "template" as const,
    provenance: [],
    omitted: [],
    sections: [],
  }
  const index = { schemaVersion: 1 as const, entities: [], relations: [] }
  assert.throws(() => compileNavigationViews({ guide: entries }, [document], index), /Cycle/)
  assert.throws(
    () =>
      compileNavigationViews(
        {
          guide: defineNavigation([nav.directory("guide", { children: [nav.auto(), nav.auto()] })]),
        },
        [document],
        index,
      ),
    /one automatic segment/,
  )
})

test("folder metadata uses the same navigation builders and serialized nodes as named sidebars", async (t) => {
  const { root, put } = await fixture()
  t.after(() => rm(root, { recursive: true, force: true }))
  await Promise.all([
    put("content/pages/guide/index.md", "# Guide"),
    put("content/pages/guide/start.md", "# Start"),
    put("content/pages/guide/later.md", "# Later"),
    put("content/pages/guide/draft.md", "---\ndraft: true\n---\n# Draft"),
    put("content/pages/guide/learn/lesson.md", "# Lesson"),
    put("content/pages/reference/index.md", "# Reference"),
    put(
      "content/pages/drafts/_meta.json",
      JSON.stringify({ pages: [nav.separator("Draft pages")] }),
    ),
    put("content/pages/drafts/index.md", "---\ndraft: true\n---\n# Drafts"),
    put(
      "content/pages/guide/_meta.ts",
      `
      import { defineMeta, nav } from "@docs-sdk-dev/core"
      export default defineMeta({
        title: "Handbook",
        pages: [
          "index", "draft",
          nav.group("First steps", [nav.document("guide/start"), nav.document("reference/index")]),
          nav.separator("Further reading"),
          nav.auto(),
        ],
      })
      `,
    ),
    put(
      "content/pages/guide/learn/_meta.json",
      JSON.stringify({ pages: [nav.link("Teaching resources", "https://example.com/"), "..."] }),
    ),
    put(
      "content/pages/guide/later.navigation.ts",
      'import { nav } from "@docs-sdk-dev/core"; export default [nav.document("guide/later", {title: "Later companion"})]',
    ),
  ])

  const { manifest } = await compileWebPublication(root)
  const reader = createReader(manifest, async () => "")
  const identity = (route: string) =>
    manifest.documents.find((document) => document.route === route)!.identity
  const tree = reader.navigation(identity("/guide/"))?.view.nodes[0]
  assert.equal(tree?.title, "Handbook")
  assert.deepEqual(
    tree?.children?.map(({ title }) => title),
    ["Guide", "First steps", "Further reading", "Later", "Learn"],
  )
  assert.deepEqual(
    tree?.children?.[1]?.children?.map(({ route }) => route),
    ["/guide/start/", "/reference/"],
  )
  assert.equal(
    reader.navigation(identity("/guide/later/"))?.view.nodes[0]?.title,
    "Later companion",
  )
  assert.equal(
    reader.navigation(identity("/guide/learn/lesson/"))?.view.nodes[0]?.children?.[0]?.title,
    "Teaching resources",
  )
  assert.ok(reader.navigation(identity("/reference/")))
  assert.ok(!manifest.navigationViews?.some(({ name }) => name === "drafts/navigation"))

  await put("content/pages/guide/navigation.json", "[]")
  await assert.rejects(compileWebPublication(root), {
    code: "DOCS_RESOURCE_CONFLICT",
    message: /Duplicate navigation view guide\/navigation/,
  })
})

test("JSON folder navigation recognizes escaped property names", async (t) => {
  const { root, put } = await fixture()
  t.after(() => rm(root, { recursive: true, force: true }))
  await put("content/pages/guide/start.md", "# Start")
  await put(
    "content/pages/guide/_meta.json",
    String.raw`{"pages":[{"ki\u006ed":"link","label":"More","href":"https://example.com/"}]}`,
  )
  const { manifest } = await compileWebPublication(root)
  const page = manifest.documents.find(({ route }) => route === "/guide/start/")!
  const reader = createReader(manifest, async () => "")
  assert.equal(reader.navigation(page.identity)?.view.nodes[0]?.children?.[0]?.title, "More")
})
