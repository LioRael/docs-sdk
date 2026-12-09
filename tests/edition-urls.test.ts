import { copyPlayground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { tmpdir } from "node:os"
import { existsSync } from "node:fs"
import {
  checkEditionRoutes,
  createManifest,
  defaultEditionRedirects,
  discoverPages,
  editionPrefix,
  editionRoute,
  removedRoutes,
  routeStyle,
  scopeRootRedirects,
  urlPolicy,
} from "@docs-sdk-dev/core"
import { capture, loadProject, project, projectRedirects } from "../packages/node/src/project.ts"
import { publish } from "../packages/cli/src/web.ts"
import { migrateFumadocs } from "../packages/cli/src/migrate.ts"
import { renderPage } from "../examples/react/src/page.ts"

const identity = (scope: string, id: string, dimensions: Record<string, string> = {}) => ({
  scope,
  id,
  dimensions,
})
const page = (
  scope: string,
  id: string,
  dimensions: Record<string, string>,
  style: Parameters<typeof editionRoute>[2],
) => ({
  key: `${scope}/${id}@${JSON.stringify(dimensions)}`,
  title: id,
  route: editionRoute(identity(scope, id, dimensions), id, style),
  identity: identity(scope, id, dimensions),
  provenance: [{ source: `content/pages/${scope}/${id}.md` }],
})

test("values-style routes lead with dimension values in the project's order and can omit defaults", () => {
  const fr = identity("cli", "install", { version: "v2", locale: "fr" })
  assert.equal(
    editionRoute(fr, "install"),
    "/cli/version/v2/locale/fr/install/",
    "the default stays the pairs style",
  )
  assert.equal(editionRoute(fr, "install", { editions: "values" }), "/v2/fr/cli/install/")
  assert.equal(
    editionRoute(fr, "install", { order: ["locale", "version"], editions: "values" }),
    "/fr/v2/cli/install/",
  )
  const omit = {
    order: ["locale", "version"],
    editions: "values" as const,
    omit: { version: "v2", locale: "en" },
  }
  assert.equal(editionRoute(fr, "install", omit), "/fr/cli/install/")
  assert.equal(
    editionRoute(identity("cli", "install", { version: "v2", locale: "en" }), "install", omit),
    "/cli/install/",
  )
  assert.equal(
    editionRoute(identity("cli", "install"), "install", omit),
    "/cli/install/",
    "a page without editions keeps its URL",
  )
  assert.equal(
    editionRoute(fr, "install", { omit: { locale: "fr" } }),
    "/cli/version/v2/install/",
    "pairs can omit defaults too",
  )
  assert.equal(
    editionPrefix(
      { version: "v1", locale: "fr" },
      { order: ["locale", "version"], editions: "values" },
    ),
    "/fr/v1",
  )
  assert.equal(editionPrefix({ version: "v1" }, ["version"]), "", "pairs URLs have no prefix")
})

test("the urls setting is checked field by field and resolves to one route style", () => {
  assert.deepEqual(urlPolicy(undefined), {})
  assert.deepEqual(
    routeStyle(
      ["locale"],
      urlPolicy({ editions: "values", omitDefaults: true }, { defaultLocale: "en" }),
      { defaultLocale: "en" },
    ),
    { order: ["locale"], editions: "values", omit: { locale: "en" } },
  )
  assert.deepEqual(
    routeStyle(undefined, {}, { defaultLocale: "en" }),
    {},
    "without urls, nothing changes",
  )
  for (const [input, field] of [
    ["values", "urls"],
    [{ editions: "flat" }, "urls.editions"],
    [{ style: "values" }, "urls.style"],
    [{ editions: "values", omitDefaults: true }, "urls.omitDefaults"],
    [{ redirectPairs: true }, "urls.redirectPairs"],
    [{ editions: "values", redirectPairs: "yes" }, "urls.redirectPairs"],
  ] as const)
    assert.throws(
      () => urlPolicy(input, {}, "docs.config.ts"),
      (error: { code: string; location: { field: string; source: string } }) =>
        error.code === "DOCS_PROJECT_INVALID" &&
        error.location.field === field &&
        error.location.source === "docs.config.ts",
      JSON.stringify(input),
    )
})

test("localized root pages retain their placement when generating edition aliases", () => {
  const english = {
    route: "/",
    placementRoute: "/",
    identity: { scope: "site", id: "landing", dimensions: { locale: "en" } },
  }
  const chinese = {
    ...english,
    route: "/zh-CN/",
    identity: { ...english.identity, dimensions: { locale: "zh-CN" } },
  }
  assert.deepEqual(
    defaultEditionRedirects(
      [english, chinese],
      { defaultLocale: "en" },
      { editions: "values", omit: { locale: "en" } },
      [],
      { pairs: true },
    ),
    [
      { from: "/en/", to: "/" },
      { from: "/locale/en/", to: "/" },
      { from: "/locale/zh-CN/", to: "/zh-CN/" },
    ],
  )
})

test("values-style aliases, pairs redirects and scope roots follow the canonical URLs", () => {
  const policy = { defaultVersion: "v2", defaultLocale: "en" }
  const full = { order: ["locale", "version"], editions: "values" as const }
  const pages = [
    page("cli", "install", { version: "v2", locale: "en" }, full),
    page("cli", "install", { version: "v2", locale: "fr" }, full),
    page("cli", "install", { version: "v1", locale: "en" }, full),
  ]
  assert.deepEqual(
    defaultEditionRedirects(pages, policy, full),
    [
      { from: "/cli/install/", to: "/en/v2/cli/install/" },
      { from: "/en/cli/install/", to: "/en/v2/cli/install/" },
      { from: "/fr/cli/install/", to: "/fr/v2/cli/install/" },
      { from: "/v1/cli/install/", to: "/en/v1/cli/install/" },
      { from: "/v2/cli/install/", to: "/en/v2/cli/install/" },
    ],
    "the full URL is canonical; shorter ones redirect",
  )
  const short = { ...full, omit: { version: "v2", locale: "en" } }
  const omitted = [
    page("cli", "install", { version: "v2", locale: "en" }, short),
    page("cli", "install", { version: "v2", locale: "fr" }, short),
  ]
  assert.deepEqual(
    omitted.map((item) => item.route),
    ["/cli/install/", "/fr/cli/install/"],
  )
  assert.deepEqual(
    defaultEditionRedirects(omitted, policy, short),
    [
      { from: "/en/cli/install/", to: "/cli/install/" },
      { from: "/en/v2/cli/install/", to: "/cli/install/" },
      { from: "/fr/v2/cli/install/", to: "/fr/cli/install/" },
      { from: "/v2/cli/install/", to: "/cli/install/" },
    ],
    "with omitted defaults the longer URLs redirect to the short one",
  )
  const pairs = defaultEditionRedirects(omitted, policy, short, [], { pairs: true }).filter(
    (redirect) => redirect.from.includes("/locale/"),
  )
  assert.deepEqual(
    pairs,
    [
      { from: "/cli/locale/en/install/", to: "/cli/install/" },
      { from: "/cli/locale/en/version/v2/install/", to: "/cli/install/" },
      { from: "/cli/locale/fr/install/", to: "/fr/cli/install/" },
      { from: "/cli/locale/fr/version/v2/install/", to: "/fr/cli/install/" },
    ],
    "after switching, the pairs-style URLs redirect",
  )
  assert.deepEqual(
    scopeRootRedirects(omitted, policy, [], short).filter((redirect) =>
      ["/cli/", "/fr/cli/", "/fr/", "/en/cli/"].includes(redirect.from),
    ),
    [
      { from: "/cli/", to: "/cli/install/" },
      { from: "/en/cli/", to: "/cli/install/" },
      { from: "/fr/", to: "/fr/cli/install/" },
      { from: "/fr/cli/", to: "/fr/cli/install/" },
    ],
    "each edition prefix answers for its scopes and opens its first section",
  )
  assert.deepEqual(
    scopeRootRedirects(omitted, policy, ["/fr/cli/"], short)
      .map((redirect) => redirect.from)
      .includes("/fr/cli/"),
    false,
    "a taken URL stays",
  )
})

test("values-style URLs refuse values that read as a section, a site directory or another dimension", () => {
  const style = { editions: "values" as const }
  const fails = (documents: ReturnType<typeof page>[], pattern: RegExp, source: string) =>
    assert.throws(
      () => checkEditionRoutes(documents, style, ["search"]),
      (error: { code: string; message: string; location: { source: string; field: string } }) =>
        error.code === "DOCS_PROJECT_INVALID" &&
        pattern.test(error.message) &&
        error.location.source === source &&
        error.location.field === "urls.editions",
    )
  fails(
    [
      page("guide", "intro", {}, style),
      page("fr", "intro", {}, style),
      page("cli", "install", { locale: "fr" }, style),
    ],
    /the fr section/,
    "content/pages/cli/install.md",
  )
  fails(
    [page("cli", "install", { locale: "search" }, style)],
    /a directory the build writes/,
    "content/pages/cli/install.md",
  )
  fails(
    [
      page("cli", "install", { version: "en" }, style),
      page("cli", "setup", { locale: "en" }, style),
    ],
    /both a version and a locale/,
    "content/pages/cli/setup.md",
  )
  checkEditionRoutes(
    [page("fr", "intro", {}, {}), page("cli", "install", { locale: "fr" }, {})],
    {},
    ["search"],
  )
})

test("a full build in the values style publishes, links, redirects and indexes the new URLs", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/edition-urls-"))
  try {
    await copyPlayground(root)
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    const files: Record<string, string> = {
      "content/pages/tool/@version=v2/@locale=en/install.md":
        "# Install\n\nRun the installer, then [configure](./configure.md).\n",
      "content/pages/tool/@version=v2/@locale=en/configure.md": "# Configure\n\nSet the options.\n",
      "content/pages/tool/@version=v2/@locale=fr/install.md":
        "# Installer\n\nLancez l'installateur.\n",
      "content/pages/tool/@version=v1/@locale=en/install.md": "# Install\n\nThe v1 installer.\n",
    }
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(resolve(root, path)), { recursive: true })
      await writeFile(resolve(root, path), text)
    }
    const definition = resolve(root, "docs.config.ts")
    const original = await readFile(definition, "utf8")
    const settings = original
      .replace(/  scopes: \{[\s\S]*?\n  \},\n/, "")
      .replace(
        "dimensions: readingDimensions,",
        'dimensions: { locale: {}, version: { default: "v2" }, ...readingDimensions },',
      )
      .replace(
        "/components/version/v1/locale/en/disclosure/",
        "/components/locale/en/version/v1/disclosure/",
      )
    await writeFile(definition, settings)
    const before = await capture(root)
    const pairsProject = await loadProject(root, before)
    const pairsDocuments = await project(before, pairsProject).compile()
    const pairsManifest = {
      ...createManifest(pairsDocuments, "pairs"),
      redirects: projectRedirects(
        pairsDocuments,
        pairsProject.redirects,
        pairsProject.editions,
        pairsProject.dimensions,
      ),
    }

    await writeFile(
      definition,
      settings
        .replace("/components/locale/en/version/v1/disclosure/", "/v1/components/disclosure/")
        .replace(
          "defineConfig({",
          'defineConfig({ editions: { defaultLocale: "en" }, urls: { editions: "values", omitDefaults: true, redirectPairs: true },',
        ),
    )
    const snapshot = await capture(root)
    const loaded = await loadProject(root, snapshot)
    const documents = await project(snapshot, loaded).compile()
    assert.deepEqual(
      documents
        .filter((document) => document.identity.scope === "tool")
        .map((document) => document.route)
        .sort(),
      ["/fr/tool/install/", "/tool/configure/", "/tool/install/", "/v1/tool/install/"],
    )
    const redirects = projectRedirects(
      documents,
      loaded.redirects,
      loaded.editions,
      loaded.dimensions,
      loaded.urls,
    )
    assert.deepEqual(
      removedRoutes(pairsManifest, {
        routes: documents.map((document) => document.route),
        redirects,
      }),
      [],
      "with redirectPairs, every pairs-style URL still answers",
    )
    const withoutPairs = projectRedirects(
      documents,
      loaded.redirects,
      loaded.editions,
      loaded.dimensions,
      { editions: "values", omitDefaults: true },
    )
    assert.ok(
      removedRoutes(pairsManifest, {
        routes: documents.map((document) => document.route),
        redirects: withoutPairs,
      }).includes("/tool/locale/fr/version/v2/install/"),
      "without it, impact lists the old URLs",
    )

    await publish(root, snapshot, documents, {
      site: loaded.site,
      redirects: loaded.redirects,
      dimensions: loaded.dimensions,
      editions: loaded.editions,
      urls: loaded.urls,
    })
    const site = (path: string) => readFile(resolve(root, "dist/site", path), "utf8")
    const english = await site("tool/install/index.html")
    assert.match(
      english,
      /href="\/tool\/configure\/">configure<\/a>/,
      "relative links resolve to the new URLs",
    )
    const french = await site("fr/tool/install/index.html")
    assert.match(french, /<html lang="fr"(?: |>)/)
    assert.match(
      french,
      /<link rel="alternate" hreflang="en" href="https:\/\/docs-sdk\.dev\/tool\/install\/">/,
    )
    assert.match(
      french,
      /href="\/tool\/install\/"[^>]*>English</,
      "the language switcher links the English URL",
    )
    assert.match(await site("content/fr/tool/install/index.md"), /Lancez/)
    for (const [from, to] of [
      ["en/tool/install", "/tool/install/"],
      ["fr/v2/tool/install", "/fr/tool/install/"],
      ["tool/locale/fr/version/v2/install", "/fr/tool/install/"],
      ["en/v1/tool/install", "/v1/tool/install/"],
    ])
      assert.match(await site(`${from}/index.html`), new RegExp(`url=${to}`), from)
    assert.match(
      await site("fr/tool/index.html"),
      /url=\/(?:fr\/)?tool\//,
      "the French tool section",
    )
    assert.match(
      await site("fr/index.html"),
      /url=\//,
      "the French edition opens its first section",
    )
    const sitemap = await site("sitemap.xml")
    assert.ok(
      sitemap.includes("<loc>https://docs-sdk.dev/fr/tool/install/</loc>") &&
        !sitemap.includes("<loc>https://docs-sdk.dev/en/tool/install/</loc>"),
    )
    assert.match(sitemap, /hreflang="fr" href="https:\/\/docs-sdk\.dev\/fr\/tool\/install\/"/)
    assert.ok((await site("manifest.json")).includes('"/fr/tool/install/"'))
    assert.ok(
      existsSync(resolve(root, "dist/site/search/fr")) &&
        existsSync(resolve(root, "dist/site/search/en")),
      "search shards per locale",
    )

    // React renders the same edition parts from the manifest alone.
    const manifest = createManifest(documents, "values")
    const frenchKey = manifest.documents.find(
      (document) => document.route === "/fr/tool/install/",
    )!.key
    const { buildSemanticIndex } = await import("@docs-sdk-dev/core")
    const { digest } = await import("../packages/node/src/project.ts")
    assert.match(
      renderPage({
        manifest,
        semantic: buildSemanticIndex(documents, { digest }).index,
        documentKey: frenchKey,
      }),
      /href="\/tool\/install\/"/,
    )

    // A value equal to a section, or two pages at one URL, fail at the page.
    await mkdir(resolve(root, "content/pages/fr"), { recursive: true })
    await writeFile(
      resolve(root, "content/pages/fr/hello.md"),
      "# Hello\n\nA section named like a locale.\n",
    )
    const clash = await capture(root)
    await assert.rejects(
      async () => project(clash, await loadProject(root, clash)).compile(),
      (error: { code: string; location: { source?: string; field?: string } }) =>
        error.code === "DOCS_PROJECT_INVALID" &&
        /@locale=fr/.test(error.location.source ?? "") &&
        error.location.field === "urls.editions",
    )
    await rm(resolve(root, "content/pages/fr"), { recursive: true })
    await writeFile(resolve(root, "content/pages/tool/install.md"), "# Install\n\nNo edition.\n")
    const duplicate = await capture(root)
    await assert.rejects(
      async () => project(duplicate, await loadProject(root, duplicate)).compile(),
      (error: { code: string; message: string; location: { source?: string } }) =>
        error.code === "DOCS_DOCUMENT_DUPLICATE" &&
        /\/tool\/install\//.test(error.message) &&
        /content\/pages\/tool\//.test(error.location.source ?? ""),
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("a Fumadocs i18n migration proposes values-style URLs that keep the language first", async (t) => {
  const root = await mkdtemp(resolve(tmpdir(), "docs-i18n-migration-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const write = async (path: string, text: string) => {
    await mkdir(dirname(resolve(root, path)), { recursive: true })
    await writeFile(resolve(root, path), text)
  }
  await write("content/docs/index.mdx", "# Home\n\nWelcome.\n")
  await write("content/docs/guide.mdx", "# Guide\n\nRead [home](/docs).\n")
  await write("content/docs/index.fr.mdx", "# Accueil\n\nBienvenue.\n")
  await write("content/docs/guide.fr.mdx", "# Guide\n\nLisez [l'accueil](/docs).\n")
  await write("content/docs/only.mdx", "# Only\n\nEnglish only.\n")
  await write("content/docs/meta.json", JSON.stringify({ pages: ["index", "guide", "only"] }))
  const plan = await migrateFumadocs(root, {
    i18n: { languages: ["en", "fr"], defaultLanguage: "en" },
    includeContent: true,
  })
  assert.deepEqual(plan.config, {
    dimensions: ["locale"],
    editions: { defaultLocale: "en", locales: ["en", "fr"], fallbackToDefaultLocale: true },
    urls: { editions: "values" },
  })
  assert.deepEqual(
    plan.pages.map((item) => [item.locale, item.oldUrl, item.route]),
    [
      ["en", "/en/docs", "/en/docs/index/"],
      ["en", "/en/docs/guide", "/en/docs/guide/"],
      ["en", "/en/docs/only", "/en/docs/only/"],
      ["fr", "/fr/docs", "/fr/docs/index/"],
      ["fr", "/fr/docs/guide", "/fr/docs/guide/"],
    ],
    "Fumadocs URLs already match: only index pages need redirects",
  )
  assert.deepEqual(
    plan.redirects.map((redirect) => redirect.from),
    ["/en/docs", "/fr/docs"],
  )
  assert.ok(
    plan.diagnostics.some(
      (item) => item.code === "MIGRATE_UNTRANSLATED" && item.source === "content/docs/only",
    ),
  )
  const text = (path: string) => plan.files.find((file) => file.path === path)?.text
  assert.match(
    text("@locale=fr/guide.mdx")!,
    /\[l'accueil\]\(index\.mdx\)/,
    "an absolute link opens the page in its own language",
  )
  assert.match(text("redirects.ts")!, /export const migratedUrls = \{"editions":"values"\}/)
  const discovered = discoverPages(
    plan.files
      .filter((file) => file.path.endsWith(".mdx") || file.path.endsWith(".json"))
      .map((file) => ({ path: `content/pages/docs/${file.path}`, text: file.text! })),
    "content/pages",
  )
  assert.deepEqual(
    discovered.pages.map((item) => [item.scope, item.id, item.dimensions?.locale]).sort(),
    [
      ["docs", "guide", "en"],
      ["docs", "guide", "fr"],
      ["docs", "index", "en"],
      ["docs", "index", "fr"],
      ["docs", "only", "en"],
    ],
  )

  const hidden = await migrateFumadocs(root, {
    i18n: { languages: ["en", "fr"], defaultLanguage: "en", hideLocale: "default-locale" },
  })
  assert.deepEqual(hidden.config?.urls, { editions: "values", omitDefaults: true })
  assert.deepEqual(
    hidden.pages.filter((item) => item.id === "guide").map((item) => [item.oldUrl, item.route]),
    [
      ["/docs/guide", "/docs/guide/"],
      ["/fr/docs/guide", "/fr/docs/guide/"],
    ],
  )

  await write("content/folders/en/index.mdx", "# Home\n\nWelcome.\n")
  await write("content/folders/fr/index.mdx", "# Accueil\n\nBienvenue.\n")
  const dir = await migrateFumadocs(root, {
    source: "content/folders",
    i18n: { languages: ["en", "fr"], defaultLanguage: "en", parser: "dir" },
  })
  assert.deepEqual(
    dir.pages.map((item) => [item.scope, item.locale, item.route]),
    [
      ["docs", "en", "/en/docs/index/"],
      ["docs", "fr", "/fr/docs/index/"],
    ],
  )
  await assert.rejects(
    migrateFumadocs(root, { i18n: { languages: ["en"], defaultLanguage: "de" } }),
    { code: "DOCS_OPERATION_INPUT" },
  )
})
