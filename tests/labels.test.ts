import test from "node:test"
import assert from "node:assert/strict"
import {
  clientLabelKeys,
  englishLabels,
  readClientLabels,
  fill,
  labelsFor,
  resolveThemeLabels,
  themeLabelSources,
} from "@docs-sdk-dev/web/labels"
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { compileWebPublication } from "../packages/node/src/web-publication.js"
import { capture, loadProject } from "../packages/node/src/project.js"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"

test("browser defaults match every client label without a page payload", () => {
  assert.deepEqual(
    readClientLabels(),
    Object.fromEntries(clientLabelKeys.map((key) => [key, englishLabels[key]])),
  )
})

test("labels come from the project's overrides, then the built-in language, then English", () => {
  assert.equal(labelsFor("en").onThisPage, "On this page")
  assert.equal(labelsFor("fr").onThisPage, "Sur cette page")
  assert.equal(
    labelsFor("fr-CA").onThisPage,
    "Sur cette page",
    "a regional locale uses its language",
  )
  assert.equal(labelsFor("de").onThisPage, "On this page", "no built-in German: English")
  const german = labelsFor("de", { de: { onThisPage: "Auf dieser Seite" } })
  assert.deepEqual([german.onThisPage, german.search], ["Auf dieser Seite", "Search"])
  assert.equal(
    labelsFor("fr-CA", { fr: { search: "Chercher" }, "fr-CA": { search: "Trouver" } }).search,
    "Trouver",
  )
  assert.deepEqual(
    Object.keys(labelsFor("fr")),
    Object.keys(englishLabels),
    "every built-in language is complete",
  )
})

test("unknown labels and empty text are configuration errors; placeholders fill in", () => {
  assert.throws(
    () => labelsFor("en", { en: { onThisPag: "x" } }),
    /site\.labels\.en\.onThisPag is not a label/,
  )
  assert.throws(
    () => labelsFor("en", { fr: { search: " " } }),
    /site\.labels\.fr\.search must be non-empty text/,
  )
  assert.equal(
    fill(labelsFor("fr").searchNoResults, { query: "x" }),
    "Aucune section ne correspond à « x ».",
  )
})

test("built-in French and Simplified Chinese cover every label and use valid placeholders", () => {
  for (const locale of ["fr", "zh-CN"]) {
    const { labels, origins } = resolveThemeLabels(locale)
    assert.deepEqual(Object.keys(labels), Object.keys(englishLabels))
    assert.ok(Object.values(origins).every(({ source }) => source === locale))
    assert.doesNotThrow(() => labelsFor(locale, { [locale]: labels }))
  }
  assert.equal(labelsFor("zh-Hans-SG").closeSearch, "关闭搜索")
  assert.equal(labelsFor("zh-Hant-TW").closeSearch, "Close search")
  assert.throws(() => labelsFor("fr", { fr: { searchNoResults: "Aucune réponse." } }), /\{query\}/)
  assert.throws(
    () => labelsFor("fr", { fr: { closeSearch: "Fermer {query}" } }),
    /does not accept placeholders/,
  )
  assert.throws(
    () =>
      labelsFor("fr", {
        fr: { searchNoResults: "Aucun résultat pour {query} {unexpected-token}." },
      }),
    /must use the placeholders \{query\}/,
  )
})

test("language packs apply deterministic per-label precedence and report both conflicting sources", () => {
  const community = {
    locale: "fr-ca",
    labels: { searchDocs: "Rechercher au Canada", onThisPage: "Dans ce guide" },
    origin: { kind: "extension", source: "community/ca" },
  } as const
  const project = {
    locale: "fr-CA",
    labels: { searchDocs: "Chercher dans nos guides", closeSearch: "Fermer le panneau" },
    origin: { kind: "file", source: "site/labels/fr-CA.json" },
  } as const
  const sources = [
    ...themeLabelSources({
      "fr-CA": { searchDocs: "Recherche dans nos guides" },
      fr: { search: "Chercher" },
    }),
    project,
    community,
  ]
  const { labels, origins } = resolveThemeLabels("fr-CA", sources)
  assert.deepEqual(resolveThemeLabels("fr-CA", [...sources].reverse()), { labels, origins })
  assert.equal(labels.searchDocs, "Recherche dans nos guides")
  assert.equal(labels.search, "Chercher")
  assert.deepEqual(origins.searchDocs, { kind: "config", source: "docs.config.ts" })
  assert.deepEqual(origins.closeSearch, project.origin)
  assert.deepEqual(origins.onThisPage, community.origin)
  assert.deepEqual(origins.closeSidebar, { kind: "builtin", source: "fr" })
  assert.throws(
    () =>
      resolveThemeLabels("fr-CA", [
        community,
        {
          ...community,
          locale: "fr-CA",
          origin: { kind: "extension", source: "another/ca" },
        },
      ]),
    /community\/ca.*conflicts with another\/ca/,
  )
  assert.throws(
    () => labelsFor("fr", { fr: { constructor: "unrecognized" } }),
    /constructor is not a label/,
  )
})

test("snapshot discovers theme label JSON with no config and publishes current overrides", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-theme-labels-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = "site/labels/en.json"
  await mkdir(join(root, "site/labels"), { recursive: true })
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(join(root, "content/pages/index.md"), "# Welcome\n\nHello.\n")
  await writeFile(join(root, path), JSON.stringify({ searchDocs: "Search project documentation" }))
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  assert.deepEqual(resolveThemeLabels("en", definition.themeLabelSources).origins.searchDocs, {
    kind: "file",
    source: path,
  })
  const publication = await compileWebPublication(root)
  assert.equal(
    createCompiledPublication(publication).readLabels("en").searchDocs,
    "Search project documentation",
  )
  await writeFile(join(root, path), '{"accessSignOut":"  "}')
  await assert.rejects(compileWebPublication(root), {
    code: "DOCS_SITE_INVALID",
    location: { source: path, field: "site.labels.en.accessSignOut" },
  })
  await writeFile(join(root, path), '{\n"searchDocs":"Search old",\n"searchDocs":"Search new"\n}')
  await assert.rejects(compileWebPublication(root), {
    code: "DOCS_SITE_INVALID",
    message: /Duplicate property "searchDocs"/,
    location: { source: path, line: 3 },
  })
  await writeFile(join(root, path), '{"searchDocs":"Search revised documentation"}')
  const updated = await compileWebPublication(root)
  assert.notEqual(updated.manifest.buildRevision, publication.manifest.buildRevision)
  assert.equal(
    createCompiledPublication(updated).readLabels("en").searchDocs,
    "Search revised documentation",
  )
})

test("the same catalog loads an installed language pack through an Extension activation", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-theme-label-extension-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const put = async (file: string, content: string) => {
    const path = join(root, file)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, content)
  }
  await put("package.json", '{"type":"module"}')
  await put(
    "node_modules/community-labels/package.json",
    '{"name":"community-labels","type":"module","exports":"./index.js","version":"1.0.0"}',
  )
  await put(
    "node_modules/community-labels/index.js",
    `export default {
    id: "community/labels", version: "1.0.0",
    themeLabels: [{ locale: "de", labels: { closeSearch: "Suche schließen", onThisPage: "Auf dieser Seite" } }],
  }`,
  )
  await put("content/extensions/german.extension.ts", 'export { default } from "community-labels"')
  await put("site/labels/de.json", '{"closeSearch":"Suchfenster schließen"}')
  await put(
    "docs.config.ts",
    'export default { site: { labels: { de: { closeSearch: "Suche beenden" } } } }',
  )
  const definition = await loadProject(root, await capture(root))
  const { labels, origins } = resolveThemeLabels("de", definition.themeLabelSources)
  assert.equal(labels.closeSearch, "Suche beenden")
  assert.equal(labels.onThisPage, "Auf dieser Seite")
  assert.equal(labels.previousPage, "Previous")
  assert.deepEqual(origins.onThisPage, {
    kind: "extension",
    source: "community/labels (content/extensions/german.extension.ts)",
  })
})

test("legacy project module exports remain usable with discovered labels", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-theme-label-legacy-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  await mkdir(join(root, "site/labels"), { recursive: true })
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(
    join(root, "docs.config.ts"),
    'export const site = { labels: { fr: { searchDocs: "Chercher dans la documentation" } } }; export const collections = () => ({})\nexport default { site, collections: Object.values(collections()) }\n',
  )
  await writeFile(join(root, "site/labels/fr.json"), '{"closeSearch":"Fermer le panneau"}')
  const definition = await loadProject(root, await capture(root))
  assert.equal(definition.site?.labels?.fr?.searchDocs, "Chercher dans la documentation")
  assert.equal(definition.site?.labels?.fr?.closeSearch, "Fermer le panneau")
})
