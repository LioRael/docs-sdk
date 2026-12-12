import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { defineDimensions, planAccessView, publicAccessView } from "@docs-sdk-dev/core"
import { localeDimension } from "@docs-sdk-dev/reader"
import { createEditions, localeAlternates } from "@docs-sdk-dev/core"
import { createSearch, splitSearchIndex } from "@docs-sdk-dev/reader/search"
import { openDocs } from "@docs-sdk-dev/reader"
import { defineSearch } from "@docs-sdk-dev/reader/retrieval"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { pageActionsTheme } from "@docs-sdk-dev/react/page-actions"
import { createPublishedDocumentPresenter } from "@docs-sdk-dev/web/runtime"
import { reportDerivations } from "../packages/node/src/derivations.ts"
import { compileWebPublication } from "../packages/node/src/web-publication.ts"
import { buildSite } from "../packages/site/src/build.ts"
import { serveSite } from "../packages/site/src/site-server.ts"

test("locale role retains conventional locale and rejects ambiguous or preference roles", () => {
  assert.equal(localeDimension(), "locale")
  assert.equal(
    localeDimension({ axes: defineDimensions({ locale: { values: ["en"] } }) }),
    "locale",
  )
  assert.equal(
    localeDimension({ axes: defineDimensions({ language: { role: "locale", values: ["en"] } }) }),
    "language",
  )
  assert.throws(() => defineDimensions({ locale: {}, language: { role: "locale" } }), {
    code: "DOCS_DIMENSION_CONFLICT",
    location: { field: "dimensions.language" },
  })
  assert.throws(
    () => defineDimensions({ language: { role: "locale", kind: "preference", values: ["en"] } }),
    { code: "DOCS_PROJECT_INVALID", location: { field: "dimensions.language" } },
  )
})

test("a project locale role drives discovery, editions, translations, SEO, search and native rendering", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/locale-role-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const files = {
    "package.json": '{"name":"locale-role","type":"module"}',
    "docs.config.ts": `import { defineConfig } from "@docs-sdk-dev/site/config"
export default defineConfig({
  dimensions: {
    language: { role: "locale", values: ["en", "fr"], default: "en", derivation: { from: "en" } },
  },
  urls: { editions: "values", omitDefaults: true },
  site: { url: "https://docs.example.test", theme: { navigationPreset: "sidebar" } },
})`,
    "site/labels/fr.json":
      '{"searchDocs":"Rechercher dans le guide","closeSearch":"Fermer </script>"}',
    "content/extensions/page-actions.extension.ts": `import { defineExtension } from "@docs-sdk-dev/core/extensions"
export default defineExtension({ id: "fixture/page-actions", version: "1.0.0", siteThemes: [{ id: "page-actions", server: "site/plugins/page-actions.ts" }] })`,
    "site/plugins/page-actions.ts": `import { pageActions } from "@docs-sdk-dev/site/plugins/page-actions"
export default pageActions({ targets: ["copy"] })`,
    "content/pages/guide/_meta.json": '{"title":{"en":"Guides","fr":"Guides pratiques"}}',
    "content/pages/guide/@language=en/install.md":
      "# Installing\n\nFind an installer for your machine.\n",
    "content/pages/guide/@language=fr/install.md":
      "# Installation\n\nUtilisez le programme d’installation.\n",
  }
  await Promise.all(
    Object.entries(files).map(async ([path, contents]) => {
      const target = join(root, path)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, contents)
    }),
  )

  const publication = await compileWebPublication(root)
  const { manifest, documents, search } = publication
  assert.equal(localeDimension(manifest.dimensionPolicy), "language")
  const routes = documents.map((doc) => [doc.identity.dimensions, doc.route])
  assert.deepEqual(routes, [
    [{ language: "en" }, "/guide/install/"],
    [{ language: "fr" }, "/fr/guide/install/"],
  ])
  assert.deepEqual(
    (await reportDerivations(root)).rows.map(({ status, target }) => ({
      status,
      locale: target.context.language,
    })),
    [{ status: "untracked", locale: "fr" }],
  )
  const french = documents.find(({ identity }) => identity.dimensions.language === "fr")!
  const english = documents.find(({ identity }) => identity.dimensions.language === "en")!
  assert.equal(
    createEditions(documents, { editions: manifest.dimensionPolicy }).resolve(french.identity)
      .status,
    "exact",
  )
  assert.equal(search.localeDimension, "language")
  const frenchSearch = splitSearchIndex(search).get("fr")!
  assert.ok(frenchSearch.entries.length > 0)
  assert.ok(frenchSearch.entries.every(({ context }) => context.language === "fr"))
  assert.ok(createSearch(search).query("programme", { context: { language: "fr" } }).results.length)
  assert.deepEqual(publication.metadata?.[french.key]?.alternates, [
    { language: "en", url: "https://docs.example.test/guide/install/" },
    { language: "fr", url: "https://docs.example.test/fr/guide/install/" },
    { language: "x-default", url: "https://docs.example.test/guide/install/" },
  ])
  const present = createPublishedDocumentPresenter(manifest)
  const reactPage = renderToStaticMarkup(
    createElement(DocsPage, { page: { document: french, ...present(french) } }),
  )
  assert.match(reactPage, /lang="fr"/)
  assert.match(reactPage, /Guides pratiques/)
  assert.match(reactPage, /href="\/guide\/install\/"[^>]*hreflang="en"/i)
  assert.equal(present(english).locale, "en")
  const outlineActions = renderToStaticMarkup(
    createElement(DocsPage, {
      page: { document: french, ...present(french), outline: [] },
      theme: pageActionsTheme({
        placement: "outline",
        url: "https://docs.example.test",
        markdown: (route) => `/content${route}index.md`,
      }),
    }),
  )
  assert.match(outlineActions, /data-docs-page-region="outline"/)
  assert.match(outlineActions, /class="outline-actions"><div class="outline-page-actions"/)
  assert.match(outlineActions, /data-docs-markdown="\/content\/fr\/guide\/install\/index.md"/)
  assert.match(outlineActions, /href="https:\/\/chatgpt.com\//)
  assert.doesNotMatch(outlineActions, /class="page-actions"/)

  const { directory, inventoryRevision } = await buildSite(root, { ssr: true })
  const docs = await openDocs({
    revision: inventoryRevision,
    host: {
      readBytes: (path) => readFile(resolve(root, directory, path)),
      sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    },
    publicSearch: defineSearch({
      adapter: {
        id: "locale-test",
        query: () => search.entries.map(({ section }) => ({ section })),
      },
      fallback: "error",
    }),
  })
  const retrieval = await docs.retrieve("programme", { context: { language: "fr" } })
  assert.equal(retrieval.engine, "locale-test")
  assert.ok(retrieval.hits.length)
  assert.ok(
    retrieval.hits.every(
      ({ citation }) =>
        citation.context.language === "fr" && citation.route.startsWith("/fr/guide/install/"),
    ),
  )
  const englishMarkup = await readFile(resolve(root, directory, "guide/install/index.html"), "utf8")
  assert.doesNotMatch(englishMarkup, /data-docs-labels/)
  const frenchMarkup = await readFile(
    resolve(root, directory, "fr/guide/install/index.html"),
    "utf8",
  )
  assert.match(frenchMarkup, /<html lang="fr"/)
  assert.match(frenchMarkup, /Guides pratiques/)
  const payload = /<script[^>]+data-docs-labels[^>]*>(.*?)<\/script>/.exec(frenchMarkup)?.[1]
  assert.ok(payload)
  assert.ok(!payload.includes("<"))
  assert.partialDeepStrictEqual(JSON.parse(payload), {
    searchDocs: "Rechercher dans le guide",
    closeSearch: "Fermer </script>",
  })
  assert.match(frenchMarkup, /data-docs-page-actions/)
  assert.match(frenchMarkup, /rel="alternate" hreflang="en"/)
  assert.match(frenchMarkup, /data-docs-search-index="\/search\/fr\/"/)
  assert.match(frenchMarkup, /data-docs-locale-dimension="language"/)
  const server = await serveSite(root, { host: "127.0.0.1", port: 0 })
  t.after(server.close)
  const response = await fetch(new URL("fr/guide/install/", server.url))
  assert.equal(response.status, 200)
  assert.match(await response.text(), /<html lang="fr"/)
})

test("a bare localized original is presented as the default without changing its identity", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/default-locale-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const files = {
    "package.json": '{"name":"default-locale","type":"module"}',
    "docs.config.ts": `import { defineConfig } from "@docs-sdk-dev/site/config"
export default defineConfig({
  dimensions: { language: { role: "locale", values: ["en", "fr", "de"], default: "en" } },
  urls: { editions: "values", omitDefaults: true },
  site: { url: "https://docs.example.test" },
})`,
    "content/pages/guide/install.md": "# Install\n\nInstallation instructions.",
    "content/pages/guide/@language=fr/install.md": "# Installation\n\nProcédure d’installation.",
  }
  await Promise.all(
    Object.entries(files).map(async ([path, contents]) => {
      const target = join(root, path)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, contents)
    }),
  )
  const publication = await compileWebPublication(root)
  const { manifest, documents } = publication
  const original = documents.find(({ route }) => route === "/guide/install/")!
  const translated = documents.find(({ route }) => route === "/fr/guide/install/")!
  assert.deepEqual(original.identity.dimensions, {})
  const editions = createEditions(documents, { editions: manifest.dimensionPolicy })
  assert.deepEqual(editions.switch(original, "language", "en"), {
    value: "en",
    current: true,
    route: original.route,
  })
  assert.deepEqual(editions.switch(translated, "language", "en"), {
    value: "en",
    current: false,
    route: original.route,
  })
  assert.deepEqual(editions.switch(translated, "language", "de"), {
    value: "de",
    current: false,
  })
  const present = createPublishedDocumentPresenter(manifest)
  const reactPage = renderToStaticMarkup(
    createElement(DocsPage, { page: { document: translated, ...present(translated) } }),
  )
  assert.match(reactPage, /href="\/guide\/install\/"[^>]*hreflang="en"[^>]*>English<\/a>/i)
  assert.match(reactPage, /href="\/guide\/install\/"[^>]*>Langue: English<\/a>/)
  assert.deepEqual(publication.metadata?.[original.key]?.alternates, [
    { language: "en", url: "https://docs.example.test/guide/install/" },
    { language: "fr", url: "https://docs.example.test/fr/guide/install/" },
    { language: "x-default", url: "https://docs.example.test/guide/install/" },
  ])
  assert.equal(publication.metadata?.[original.key]?.openGraph?.locale, "en")
  const plan = planAccessView(documents, { enabled: true })!
  plan.editions = manifest.dimensionPolicy
  plan.dimensionDeclarations = manifest.dimensionDeclarations
  const publicView = publicAccessView(plan, documents)
  assert.equal(publicView.editions?.defaultLocale, "en")
  assert.deepEqual(publicView.editions?.locales, ["en", "fr"])
  assert.deepEqual(publicView.editions?.axes?.language?.values, ["en", "fr"])

  const tagged = {
    ...original,
    key: original.key + "-explicit",
    identity: { ...original.identity, dimensions: { language: "en" } },
    route: "/en/guide/install/",
  }
  const alternates = localeAlternates([...documents, tagged], "language", "en")
  assert.equal(alternates.has(original.key), false)
  assert.deepEqual(alternates.get(translated.key), [
    { locale: "en", route: tagged.route },
    { locale: "fr", route: translated.route },
  ])
})
