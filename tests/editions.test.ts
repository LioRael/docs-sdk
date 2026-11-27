import test from "node:test"
import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { capture, loadProject, project } from "../packages/cli/src/project.ts"
import { publish } from "../packages/cli/src/web.ts"

test("edition folders publish editions of one document at named URLs, in the project's dimension order", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/editions-"))
  try {
    await Promise.all(["content", "site", "package.json", "bun.lock", "packages/cli/src"].map(file => cp(resolve(checkout, file), resolve(root, file), { recursive: true })))
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    const files: Record<string, string> = {
      "content/pages/tool/@version=v2/@locale=en/install.md": "# Install\n\nRun the installer, then [configure](./configure.md).\n",
      "content/pages/tool/@version=v2/@locale=en/configure.md": "# Configure\n\nSet the options.\n",
      "content/pages/tool/@version=v2/@locale=fr/installer.md": "---\nid: install\n---\n\n# Installer\n\nLancez l'installateur, puis [configurez](./configurer.md).\n",
      "content/pages/tool/@version=v2/@locale=fr/configurer.md": "---\nid: configure\n---\n\n# Configurer\n\nRéglez les options.\n",
      "content/pages/tool/@version=v1/@locale=en/install.md": "# Install\n\nThe v1 installer.\n",
    }
    files["content/pages/tool/_meta.json"] = JSON.stringify({ title: { en: "Tool", fr: "Outil" } })
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(resolve(root, path)), { recursive: true })
      await writeFile(resolve(root, path), text)
    }
    const snapshot = await capture(root)
    const loaded = await loadProject(root, snapshot)
    const documents = await project(snapshot, loaded).compile()
    const cli = documents.filter(document => document.identity.scope === "tool")
    assert.deepEqual(cli.map(document => document.route).sort(), [
      "/tool/version/v1/locale/en/install/", "/tool/version/v2/locale/en/configure/", "/tool/version/v2/locale/en/install/",
      "/tool/version/v2/locale/fr/configure/", "/tool/version/v2/locale/fr/install/",
    ])
    const installer = cli.find(document => document.route === "/tool/version/v2/locale/fr/install/")!
    assert.deepEqual([installer.identity.id, installer.title, installer.provenance[0]!.source],
      ["install", "Installer", "content/pages/tool/@version=v2/@locale=fr/installer.md"], "installer.md (id: install) is the French edition of install")
    await publish(root, snapshot, documents, { site: loaded.site, redirects: loaded.redirects })
    const french = await readFile(resolve(root, "dist/site/tool/version/v2/locale/fr/install/index.html"), "utf8")
    assert.match(french, /<html lang="fr">/)
    assert.match(french, /<p class="scope">Outil<\/p>/, "a French page names its section in French")
    assert.match(french, /<div class="nav-group"><p>Outil<\/p>/)
    assert.match(await readFile(resolve(root, "dist/site/tool/version/v2/locale/en/install/index.html"), "utf8"), /<p class="scope">Tool<\/p>/)
    assert.match(french, /href="\/tool\/version\/v2\/locale\/fr\/configure\/">configurez<\/a>/, "a relative link stays in its edition")
    assert.match(french, /<link rel="alternate" hreflang="en" href="https:\/\/docs-sdk\.dev\/tool\/version\/v2\/locale\/en\/install\/">/)
    assert.match(french, /href="\/tool\/version\/v1\/locale\/en\/install\/"/, "the other editions are linked")
    const switchers = /<div class="editions">([^]*?)<details class="edition-list">/.exec(french)![1]!
    assert.match(switchers, /<nav class="edition-dimension" aria-label="Version"><span>Version<\/span><ul><li><span class="edition-unavailable">v1 \(indisponible\)<\/span><\/li><li><a aria-current="page" href="\/tool\/version\/v2\/locale\/fr\/install\/">v2<\/a>/,
      "no French v1, so v1 is listed without a link")
    assert.match(switchers, /aria-label="Langue"><span>Langue<\/span><ul><li><a href="\/tool\/version\/v2\/locale\/en\/install\/" hreflang="en">English<\/a><\/li><li><a aria-current="page"[^>]*>Français<\/a>/,
      "the language switcher keeps v2 and names languages in their own language")
    assert.match(french, /<summary>Toutes les éditions<\/summary>[^]*Version: v1 · Langue: English/)

    // With a policy, default editions answer at shorter URLs, German falls back to English, and a page missing from
    // v1 sends the version switcher to v1's home.
    const definition = resolve(root, "content/project.ts")
    const original = await readFile(definition, "utf8")
    await writeFile(definition, `${original}\nexport const editions = { defaultVersion: "v2", defaultLocale: "en", locales: ["en", "fr", "de"], fallbackToDefaultLocale: true }\n`)
    await mkdir(resolve(root, "content/pages/tool/@version=v1/@locale=fr"), { recursive: true })
    await writeFile(resolve(root, "content/pages/tool/@version=v1/@locale=fr/index.md"), "# Accueil v1\n\nLa version 1.\n")
    const policy = await capture(root)
    const policyProject = await loadProject(root, policy)
    await publish(root, policy, await project(policy, policyProject).compile(),
      { site: policyProject.site, redirects: policyProject.redirects, editions: policyProject.editions })
    assert.match(await readFile(resolve(root, "dist/site/tool/install/index.html"), "utf8"), /url=\/tool\/version\/v2\/locale\/en\/install\//,
      "the default edition answers at the short URL")
    assert.match(await readFile(resolve(root, "dist/site/tool/locale/fr/install/index.html"), "utf8"), /url=\/tool\/version\/v2\/locale\/fr\/install\//)
    const sitemap = await readFile(resolve(root, "dist/site/sitemap.xml"), "utf8")
    assert.ok(sitemap.includes("/tool/version/v2/locale/en/install/") && !sitemap.includes("<loc>https://docs-sdk.dev/tool/install/</loc>"),
      "short URLs stay out of the sitemap")
    const configure = await readFile(resolve(root, "dist/site/tool/version/v2/locale/fr/configure/index.html"), "utf8")
    assert.match(configure, /<a href="\/tool\/version\/v2\/locale\/en\/configure\/" class="edition-fallback" hreflang="en">Deutsch \(en English\)<\/a>/,
      "German is offered and opens the English original")
    assert.match(configure, /<a href="\/tool\/version\/v1\/locale\/fr\/index\/" class="edition-entry">v1<\/a>/, "no French v1 configure page: v1 opens v1's home")
    await writeFile(definition, original)

    // A project can put the language first.
    await writeFile(definition, `${await readFile(definition, "utf8")}\nexport const dimensions = ["locale", "version"]\n`)
    const reordered = await capture(root)
    const routes = (await project(reordered, await loadProject(root, reordered)).compile()).filter(document => document.identity.scope === "tool")
      .map(document => document.route)
    assert.ok(routes.includes("/tool/locale/fr/version/v2/install/"))
    await writeFile(definition, `${await readFile(definition, "utf8")}\nexport const dimensions = ["locale", "locale"]\n`.replace('export const dimensions = ["locale", "version"]\n', ""))
    const invalid = await capture(root)
    await assert.rejects(async () => project(invalid, await loadProject(root, invalid)).compile(), { code: "DOCS_PROJECT_INVALID" })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
