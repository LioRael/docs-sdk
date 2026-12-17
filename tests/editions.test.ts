import { copyPlayground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { publish } from "../packages/cli/src/web.ts"

/** The edition choices of a page, read from its parts' attributes in any order. */
function choices(html: string) {
  return [
    ...html.matchAll(/<nav ([^>]*data-slot="edition-dimension"[^>]*)>([^]*?)<\/nav>/g),
  ].flatMap(([, navAttrs, body]) => {
    const dimension = /data-dimension="([^"]+)"/.exec(navAttrs!)![1]
    return [
      ...body!.matchAll(/<(a|span) ([^>]*data-slot="edition-choice"[^>]*)>([^<]*)<\/\1>/g),
    ].map(([, element, attrs, text]) => {
      // A bare attribute, as Solid writes empty ones, counts as present.
      const value = (name: string) =>
        new RegExp(`(?:^| )${name}="([^"]*)"`).exec(attrs!)?.[1] ??
        (new RegExp(`(?:^| )${name}(?= |$)`).test(attrs!) ? "" : undefined)
      return [
        dimension,
        element,
        text,
        value("href"),
        value("aria-current"),
        value("data-via"),
        value("data-unavailable"),
      ]
    })
  })
}

test("edition folders publish editions of one document at named URLs, in the project's dimension order", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/editions-"))
  try {
    await copyPlayground(root)
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    const files: Record<string, string> = {
      "content/pages/tool/@version=v2/@locale=en/install.md":
        "# Install\n\nRun the installer, then [configure](./configure.md).\n",
      "content/pages/tool/@version=v2/@locale=en/configure.md": "# Configure\n\nSet the options.\n",
      "content/pages/tool/@version=v2/@locale=fr/installer.md":
        "---\nid: install\n---\n\n# Installer\n\nLancez l'installateur, puis [configurez](../../../../handbook/R%C3%A9glages%20avanc%C3%A9s.md?preview=1#options).\n",
      "content/handbook/Réglages avancés.md": "## Options\n\nRéglez les options.\n",
      "content/pages/tool/@version=v1/@locale=en/install.md": "# Install\n\nThe v1 installer.\n",
    }
    files["content/pages/tool/_meta.json"] = JSON.stringify({ title: { en: "Tool", fr: "Outil" } })
    const definition = resolve(root, "docs.config.ts")
    await writeFile(
      definition,
      (await readFile(definition, "utf8")).replace(
        "defineConfig({",
        'defineConfig({ pages: [{ scope: "tool", id: "configure", title: "Configurer", file: "content/handbook/Réglages avancés.md", dimensions: { locale: "fr", version: "v2" } }],',
      ),
    )
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(resolve(root, path)), { recursive: true })
      await writeFile(resolve(root, path), text)
    }
    const snapshot = await capture(root)
    const loaded = await loadProject(root, snapshot)
    const documents = await project(snapshot, loaded).compile()
    const cli = documents.filter((document) => document.identity.scope === "tool")
    assert.deepEqual(cli.map((document) => document.route).sort(), [
      "/tool/version/v1/locale/en/install/",
      "/tool/version/v2/locale/en/configure/",
      "/tool/version/v2/locale/en/install/",
      "/tool/version/v2/locale/fr/configure/",
      "/tool/version/v2/locale/fr/install/",
    ])
    const installer = cli.find(
      (document) => document.route === "/tool/version/v2/locale/fr/install/",
    )!
    assert.deepEqual(
      [installer.identity.id, installer.title, installer.provenance[0]!.source],
      ["install", "Installer", "content/pages/tool/@version=v2/@locale=fr/installer.md"],
      "installer.md (id: install) is the French edition of install",
    )
    await publish(root, snapshot, documents, { site: loaded.site, redirects: loaded.redirects })
    const french = await readFile(
      resolve(root, "dist/site/tool/version/v2/locale/fr/install/index.html"),
      "utf8",
    )
    assert.match(french, /<html lang="fr"(?: |>)/)
    assert.doesNotMatch(french, /<p class="scope">/)
    assert.match(
      french,
      /<div class="nav-group"[^>]*><p>Outil<\/p>/,
      "the French sidebar retains the localized group",
    )
    assert.match(
      await readFile(
        resolve(root, "dist/site/tool/version/v2/locale/en/install/index.html"),
        "utf8",
      ),
      /<div class="nav-group"[^>]*><p>Tool<\/p>/,
    )
    assert.match(
      french,
      /href="\/tool\/version\/v2\/locale\/fr\/configure\/\?preview=1#options">configurez<\/a>/,
    )
    const frenchMarkdown = await readFile(
      resolve(root, "dist/site/content/tool/version/v2/locale/fr/install/index.md"),
      "utf8",
    )
    assert.match(
      frenchMarkdown,
      /\[configurez\]\(\/tool\/version\/v2\/locale\/fr\/configure\/\?preview=1#options\)/,
    )
    assert.match(
      french,
      /<link rel="alternate" hreflang="en" href="https:\/\/docs-sdk\.dev\/tool\/version\/v2\/locale\/en\/install\/">/,
    )
    assert.match(
      french,
      /href="\/tool\/version\/v1\/locale\/en\/install\/"/,
      "the other editions are linked",
    )
    // Parts in any attribute order: each choice as [dimension, element, text, href, current, via, unavailable].
    assert.deepEqual(
      choices(french),
      [
        ["version", "span", "v1 (indisponible)", undefined, undefined, undefined, ""],
        ["version", "a", "v2", "/tool/version/v2/locale/fr/install/", "page", undefined, undefined],
        [
          "locale",
          "a",
          "English",
          "/tool/version/v2/locale/en/install/",
          undefined,
          undefined,
          undefined,
        ],
        [
          "locale",
          "a",
          "Français",
          "/tool/version/v2/locale/fr/install/",
          "page",
          undefined,
          undefined,
        ],
      ],
      "no French v1, so v1 is listed without a link; the language switcher keeps v2 and names languages in their own language",
    )
    assert.match(french, /<summary>Toutes les éditions<\/summary>[^]*Version: v1 · Langue: English/)

    // With a policy, default editions answer at shorter URLs, German falls back to English, and a page missing from
    // v1 sends the version switcher to v1's home.
    const original = await readFile(definition, "utf8")
    await writeFile(
      definition,
      original
        .replace(/  scopes: \{[\s\S]*?\n  \},\n/, "")
        .replace(
          "defineConfig({",
          'defineConfig({ editions: { defaultVersion: "v2", defaultLocale: "en", locales: ["en", "fr", "de"], fallbackToDefaultLocale: true },',
        ),
    )
    await mkdir(resolve(root, "content/pages/tool/@version=v1/@locale=fr"), { recursive: true })
    await writeFile(
      resolve(root, "content/pages/tool/@version=v1/@locale=fr/index.md"),
      "# Accueil v1\n\nLa version 1.\n",
    )
    const policy = await capture(root)
    const policyProject = await loadProject(root, policy)
    await publish(root, policy, await project(policy, policyProject).compile(), {
      site: policyProject.site,
      redirects: policyProject.redirects,
      editions: policyProject.editions,
    })
    assert.match(
      await readFile(resolve(root, "dist/site/tool/install/index.html"), "utf8"),
      /url=\/tool\/version\/v2\/locale\/en\/install\//,
      "the default edition answers at the short URL",
    )
    assert.match(
      await readFile(resolve(root, "dist/site/tool/locale/fr/install/index.html"), "utf8"),
      /url=\/tool\/version\/v2\/locale\/fr\/install\//,
    )
    const sitemap = await readFile(resolve(root, "dist/site/sitemap.xml"), "utf8")
    assert.ok(
      sitemap.includes("/tool/version/v2/locale/en/install/") &&
        !sitemap.includes("<loc>https://docs-sdk.dev/tool/install/</loc>"),
      "short URLs stay out of the sitemap",
    )
    const configure = await readFile(
      resolve(root, "dist/site/tool/version/v2/locale/fr/configure/index.html"),
      "utf8",
    )
    assert.deepEqual(
      choices(configure).filter((choice) => choice[5]),
      [
        ["version", "a", "v1", "/version/v1/locale/fr/tool/", undefined, "entry", undefined],
        [
          "locale",
          "a",
          "Deutsch (en English)",
          "/tool/version/v2/locale/en/configure/",
          undefined,
          "fallback",
          undefined,
        ],
      ],
      "no French v1 configure page: v1 opens v1's home; German is offered and opens the English original",
    )
    assert.match(
      await readFile(resolve(root, "dist/site/tool/version/v1/locale/fr/index/index.html"), "utf8"),
      /url=\/version\/v1\/locale\/fr\/tool\//,
      "the historical v1 landing page remains a redirect",
    )
    await writeFile(definition, original)

    // A project can put the language first.
    await writeFile(
      definition,
      original
        .replace(/  scopes: \{[\s\S]*?\n  \},\n/, "")
        .replace(
          "dimensions: readingDimensions,",
          "dimensions: { locale: {}, version: {}, ...readingDimensions },",
        )
        .replace(
          "/components/version/v1/locale/en/disclosure/",
          "/components/locale/en/version/v1/disclosure/",
        ),
    )
    const reordered = await capture(root)
    const routes = (await project(reordered, await loadProject(root, reordered)).compile())
      .filter((document) => document.identity.scope === "tool")
      .map((document) => document.route)
    assert.ok(routes.includes("/tool/locale/fr/version/v2/install/"))
    await writeFile(
      definition,
      original.replace("dimensions: readingDimensions,", 'dimensions: ["locale", "locale"],'),
    )
    const invalid = await capture(root)
    await assert.rejects(async () => project(invalid, await loadProject(root, invalid)).compile(), {
      code: "DOCS_PROJECT_INVALID",
    })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("derivation report pages keep the reviewed sources, filters and full summary", async (t) => {
  const { execFileSync } = await import("node:child_process")
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js")
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js")
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "derivation-pages-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const guide = resolve(root, "content/pages/guide")
  await mkdir(resolve(guide, "@locale=en"), { recursive: true })
  await mkdir(resolve(guide, "@locale=fr"), { recursive: true })
  const config = resolve(root, "docs.config.ts")
  await writeFile(
    config,
    'export default { dimensions: { locale: { values: ["en", "fr", "de"], default: "en", derivation: {from: "en"} } } }',
  )
  await writeFile(resolve(guide, "@locale=en/account.md"), "# Account\n\nAccount help.")
  await writeFile(resolve(guide, "@locale=en/sessions.md"), "# Sessions\n\nSession help.")
  await writeFile(resolve(guide, "@locale=fr/account.md"), "# Compte\n\nAide du compte.")

  const cli = resolve("packages/cli/dist/cli.js")
  const args = (...command: string[]) => [cli, ...command, "--root", root]
  const run = (...command: string[]) =>
    JSON.parse(execFileSync(process.execPath, args(...command), { encoding: "utf8" })) as {
      snapshotRevision: string
      summary: unknown
      total: number
      rows: unknown[]
      nextCursor?: string
    }
  const { snapshotRevision: expectedSnapshot } = run("validate")
  const full = run(
    "derivations",
    "--context",
    '{"locale":"fr"}',
    "--expected-snapshot",
    expectedSnapshot,
  )
  assert.equal(full.snapshotRevision, expectedSnapshot)
  assert.deepEqual(full.summary, {
    missing: 1,
    untracked: 1,
    unverifiable: 0,
    stale: 0,
    current: 0,
  })
  const first = run("derivations-page", JSON.stringify({ context: { locale: "fr" }, limit: 1 }))
  assert.equal(first.snapshotRevision, expectedSnapshot)
  assert.equal(first.total, 2)
  assert.deepEqual(first.rows, full.rows.slice(0, 1))

  const client = new Client({ name: "derivation-pages", version: "1" })
  try {
    await client.connect(
      new StdioClientTransport({ command: process.execPath, args: args("mcp", "--advanced") }),
    )
    await client.listTools()
    const { nextCursor, ...summary } = first
    assert.equal(typeof nextCursor, "string")
    const request = { context: { locale: "fr" }, expectedSnapshot, cursor: nextCursor, limit: 1 }
    const read = (changes: Record<string, unknown> = {}) =>
      client.callTool({ name: "docs_derivations_page", arguments: { ...request, ...changes } })
    const response = await read()
    assert.equal(response.isError, false, JSON.stringify(response.content))
    assert.deepEqual(response.structuredContent, { ...summary, rows: full.rows.slice(1) })
    const crossFilter = await read({ context: { locale: "de" } })
    assert.equal(crossFilter.isError, true)
    assert.match(JSON.stringify(crossFilter.content), /DOCS_DERIVATION_CURSOR/)

    await writeFile(config, 'throw new Error("Unreviewed configuration was loaded.")')
    const stale = await read()
    assert.equal(stale.isError, true)
    assert.match(JSON.stringify(stale.content), /DOCS_PLAN_STALE/)
  } finally {
    await client.close()
  }
})
