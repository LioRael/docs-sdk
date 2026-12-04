import { copyPlayground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { buildSite } from "../packages/cli/src/operations.ts"
import { publish } from "../packages/cli/src/web.ts"

/** Links to a group's pages in the page's navigation (the sidebar), not in its pager or content. */
const links = (html: string, group: string) => {
  // The sidebar holds the groups twice (open for wide screens, behind Menu for phones); count one copy.
  const sidebar = /<div class="nav-desktop">[^]*?<details class="nav-mobile">/.exec(html)?.[0] ?? ""
  return [...sidebar.matchAll(new RegExp(`href="/generated-${group}/page-\\d+/"`, "g"))].length
}

test("published sidebars preserve reachability with full, section and window navigation", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/compact-"))
  try {
    await copyPlayground(root)
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    for (const [group, count] of [
      ["a", 130],
      ["b", 130],
    ] as const) {
      await mkdir(resolve(root, `content/pages/generated-${group}`), { recursive: true })
      for (let index = 0; index < count; index++)
        await writeFile(
          resolve(root, `content/pages/generated-${group}/page-${index}.md`),
          `# ${group.toUpperCase()} ${index}\n\nPage ${index} of ${group}.\n`,
        )
    }
    const definition = resolve(root, "content/settings.ts")
    await writeFile(
      definition,
      (await readFile(definition, "utf8")).replace(
        /(navigation:\s*\{)\s*titles:/,
        '$1 sidebar: "section", titles:',
      ),
    )
    const snapshot = await capture(root)
    const loaded = await loadProject(root, snapshot)
    await publish(root, snapshot, await project(snapshot, loaded).compile(), {
      site: loaded.site,
      redirects: loaded.redirects,
    })

    const page = await readFile(resolve(root, "dist/site/generated-a/page-5/index.html"), "utf8")
    assert.equal(links(page, "a"), 130, "the current group is listed in full")
    assert.equal(links(page, "b"), 1, "another group is one link")
    assert.match(
      page,
      /<div class="nav-group"(?=[^>]*\sdata-collapsed(?:[=\s>]))[^>]*><p><a href="\/generated-b\/page-0\/">Generated b<\/a><\/p><\/div>/,
    )
    assert.match(page, /aria-current="page" href="\/generated-a\/page-5\/"/)
    const guide = await readFile(
      resolve(root, "dist/site/guide/getting-started/index.html"),
      "utf8",
    )
    assert.deepEqual(
      [links(guide, "a"), links(guide, "b")],
      [1, 1],
      "a page outside both groups links to each once",
    )
    assert.match(
      guide,
      /aria-current="page" href="\/guide\/getting-started\/"/,
      "its own group stays listed",
    )

    await writeFile(
      definition,
      (await readFile(definition, "utf8")).replace('sidebar: "section"', 'sidebar: "window"'),
    )
    const windowSnapshot = await capture(root)
    const windowProject = await loadProject(root, windowSnapshot)
    await publish(root, windowSnapshot, await project(windowSnapshot, windowProject).compile(), {
      site: windowProject.site,
      redirects: windowProject.redirects,
    })

    // Follow the actual sidebar links from the first page through every boundary, with no search or script.
    const reached = new Set(["/generated-a/page-0/"])
    for (const route of reached) {
      const html = await readFile(resolve(root, "dist/site", "." + route, "index.html"), "utf8")
      const desktop = html
        .split('<div class="nav-desktop">')[1]!
        .split('<details class="nav-mobile">')[0]!
      assert.ok(desktop.includes(`aria-current="page" href="${route}"`))
      const siblings = [...desktop.matchAll(/href="(\/generated-a\/page-\d+\/)"/g)].map(
        (match) => match[1]!,
      )
      assert.ok(siblings.length <= 24)
      assert.equal(new Set(siblings).size, siblings.length)
      for (const sibling of siblings) reached.add(sibling)
      assert.equal(links(html, "b"), 1)
    }
    assert.equal(reached.size, 130)

    // The built-in theme keeps the current section and links to the other sections in primary navigation.
    await writeFile(
      definition,
      (await readFile(definition, "utf8")).replace('sidebar: "window", ', ""),
    )
    const plain = await capture(root)
    const unset = await loadProject(root, plain)
    await publish(root, plain, await project(plain, unset).compile(), {
      site: unset.site,
      redirects: unset.redirects,
    })
    const scoped = await readFile(resolve(root, "dist/site/generated-a/page-5/index.html"), "utf8")
    assert.deepEqual([links(scoped, "a"), links(scoped, "b")], [130, 0])
    assert.match(scoped, /<nav aria-label="Primary"[^>]*>[^]*?href="\/generated-b\/page-0\/"/)

    await writeFile(
      definition,
      (await readFile(definition, "utf8")).replace(
        "navigation: { titles:",
        'navigation: { sidebar: "all", titles:',
      ),
    )
    const allSnapshot = await capture(root)
    const allProject = await loadProject(root, allSnapshot)
    await publish(root, allSnapshot, await project(allSnapshot, allProject).compile(), {
      site: allProject.site,
      redirects: allProject.redirects,
    })
    const everything = await readFile(
      resolve(root, "dist/site/generated-a/page-5/index.html"),
      "utf8",
    )
    assert.deepEqual([links(everything, "a"), links(everything, "b")], [130, 130])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("nested scopes are folders, open only on the current page's path; header tabs are the top-level sections", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/folders-"))
  try {
    await copyPlayground(root)
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    const pages = [
      ["reference/api/pets", "list-pets", "List pets"],
      ["reference/api/pets", "get-pet", "Get a pet"],
      ["reference/api/store", "order", "Order"],
    ]
    for (const [scope, id, title] of pages) {
      await mkdir(resolve(root, `content/pages/${scope}`), { recursive: true })
      await writeFile(
        resolve(root, `content/pages/${scope}/${id}.md`),
        `# ${title}\n\nAbout ${id}.\n`,
      )
    }
    // _meta.json orders a folder; without one, pages follow their order field, then title.
    await writeFile(
      resolve(root, "content/pages/reference/api/pets/_meta.json"),
      JSON.stringify({ pages: ["list-pets", "get-pet"] }),
    )
    const snapshot = await capture(root)
    const loaded = await loadProject(root, snapshot)
    await publish(root, snapshot, await project(snapshot, loaded).compile(), {
      site: loaded.site,
      redirects: loaded.redirects,
    })

    const html = await readFile(
      resolve(root, "dist/site/reference/api/pets/get-pet/index.html"),
      "utf8",
    )
    const sidebar = /<div class="nav-desktop">[^]*?<details class="nav-mobile">/.exec(html)![0]
    assert.match(
      sidebar,
      /<details class="nav-folder"(?=[^>]*\sopen(?:[=\s>]))[^>]*><summary>Api<\/summary><details class="nav-folder"(?=[^>]*\sopen(?:[=\s>]))[^>]*><summary>Pets<\/summary>/,
    )
    assert.match(
      sidebar,
      /<a href="\/reference\/api\/pets\/list-pets\/">List pets<\/a><a aria-current="page" href="\/reference\/api\/pets\/get-pet\/">Get a pet<\/a>/,
    )
    assert.match(
      sidebar,
      /<details class="nav-folder"(?![^>]*\sopen(?:[=\s>]))[^>]*><summary>Store<\/summary><a href="\/reference\/api\/store\/order\/">Order<\/a><\/details>/,
      "off the path: closed",
    )
    const tabs = /<nav aria-label="Primary"[^>]*>([^]*?)<\/nav>/.exec(html)![1]!
    assert.deepEqual(
      [...tabs.matchAll(/>([^<]+)<\/a>/g)].map((match) => match[1]),
      ["Guide", "Sample components", "Sample API", "CLI", "Sample releases"],
    )
    assert.match(
      tabs,
      /<a aria-current="true" href="[^"]+">Sample API<\/a>/,
      "the project's title names the section",
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("window navigation reaches every section and sibling folder through bounded static menus", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/wide-folders-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const sections = Array.from({ length: 45 }, (_, i) => "section-" + String(i).padStart(2, "0"))
  const folders = Array.from(
    { length: 65 },
    (_, i) => sections[22] + "/folder-" + String(i).padStart(2, "0"),
  )
  for (const scope of [...sections, ...folders]) {
    const dir = resolve(root, "content/pages", scope)
    await mkdir(dir, { recursive: true })
    await writeFile(resolve(dir, "entry.md"), "# " + scope + "\n")
  }
  await writeFile(
    resolve(root, "docs.config.ts"),
    'export const collections = () => ({})\nexport const site = { navigation: { sidebar: "window" } }\nexport default { collections: Object.values(collections()), site }\n',
  )
  await buildSite(root)
  const routes = (menu: string) =>
    [...menu.matchAll(/href="(\/section-[^"]+)"/g)].map((match) => match[1]!)
  const reached = new Set(["/section-00/entry/"])
  for (const route of reached) {
    const html = await readFile(resolve(root, "dist/site", "." + route, "index.html"), "utf8")
    const primary = /<header[^>]*>[\s\S]*?<nav[^>]*>([\s\S]*?)<\/nav>/.exec(html)![1]!
    const desktop = html
      .split('<div class="nav-desktop">')[1]!
      .split('<details class="nav-mobile">')[0]!
    const mobile = html.split('<details class="nav-mobile">')[1]!.split("</nav>")[0]!
    const links = routes(desktop)
    assert.ok(routes(primary).length <= 24)
    assert.ok(primary.includes(`aria-current="true" href="/${route.split("/")[1]}/entry/"`))
    assert.ok(links.filter((path) => path.includes("/folder-")).length <= 24)
    assert.ok(links.filter((path) => !path.includes("/folder-")).length <= 24)
    assert.deepEqual(routes(mobile), links)
    assert.ok(desktop.includes(`aria-current="page" href="${route}"`))
    for (const link of links) reached.add(link)
  }
  assert.deepEqual(
    reached,
    new Set([...sections, ...folders].map((scope) => "/" + scope + "/entry/")),
  )
})

test("auto navigation switches at 101 distinct pages and retains reachability", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/auto-sidebar-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pages = resolve(root, "content/pages/guide")
  await mkdir(resolve(pages, "@locale=fr"), { recursive: true })
  await writeFile(
    resolve(root, "docs.config.ts"),
    'export const collections = () => ({})\nexport const site = { navigation: { sidebar: "auto" } }\nexport default { collections: Object.values(collections()), site }\n',
  )
  for (let n = 0; n < 100; n++) await writeFile(resolve(pages, `page-${n}.md`), `# Page ${n}\n`)
  await writeFile(resolve(pages, "@locale=fr/page-0.md"), "# Première page\n")
  const first = "/guide/page-0/"
  async function sidebar(route: string) {
    const html = await readFile(resolve(root, "dist/site", "." + route, "index.html"), "utf8")
    const desktop = html
      .split('<div class="nav-desktop">')[1]!
      .split('<details class="nav-mobile">')[0]!
    const mobile = html.split('<details class="nav-mobile">')[1]!.split("</nav>")[0]!
    const routes = (menu: string) =>
      Array.from(menu.matchAll(/href="([^"]+)"/g), (match) => match[1]!)
    assert.deepEqual(routes(mobile), routes(desktop))
    return routes(desktop)
  }
  await buildSite(root)
  assert.equal((await sidebar(first)).length, 100)
  await writeFile(resolve(pages, "page-100.md"), "# Page 100\n")
  await buildSite(root)
  const translated = "/guide/locale/fr/page-0/"
  const visited = new Set([first, translated])
  for (const route of visited) {
    const links = await sidebar(route)
    assert.ok(links.includes(route))
    assert.ok(links.length <= 24)
    for (const link of links) visited.add(link)
  }
  assert.deepEqual(
    visited,
    new Set([translated, ...Array.from({ length: 101 }, (_, n) => `/guide/page-${n}/`)]),
  )
})

test("site.navigation is checked: sidebar accepts all, section, window and auto", async () => {
  const { siteSidebar } = await import("../packages/node/src/web.ts")
  assert.deepEqual(
    [
      siteSidebar(undefined),
      siteSidebar({ navigation: {} }),
      siteSidebar({ navigation: { sidebar: "section" } }),
    ],
    ["all", "all", "section"],
  )
  for (const navigation of [{ sidebar: "folders" }, { side: "all" }, "section", null])
    assert.throws(
      () => siteSidebar({ navigation }),
      { code: "DOCS_SITE_INVALID", message: /sidebar: "all", "section", "window" or "auto"/ },
      JSON.stringify(navigation),
    )
})

test("site.navigation.titles names scopes in the navigation and llms.txt", async () => {
  const { siteNavigationTitles } = await import("../packages/node/src/web.ts")
  assert.equal(siteNavigationTitles({}), undefined)
  assert.deepEqual(siteNavigationTitles({ navigation: { titles: { reference: " API " } } }), {
    reference: "API",
  })
  assert.deepEqual(
    siteNavigationTitles({
      navigation: { titles: { reference: { en: "API", fr: " Référence " } } },
    }),
    { reference: { en: "API", fr: "Référence" } },
  )
  for (const titles of [
    ["API"],
    { reference: "" },
    { reference: 3 },
    "API",
    null,
    { reference: {} },
    { reference: { fr: "" } },
  ])
    assert.throws(
      () => siteNavigationTitles({ navigation: { titles } }),
      { code: "DOCS_SITE_INVALID" },
      JSON.stringify(titles),
    )
  const { llmsText } = await import("@docs-sdk-dev/core")
  const manifest = {
    documents: [
      {
        identity: { scope: "reference", id: "a", dimensions: {} },
        title: "A",
        markdown: "content/a.md",
      },
    ],
  }
  assert.match(llmsText(manifest as never, "Docs", { reference: "API" }), /^## API$/m)
  assert.match(llmsText(manifest as never, "Docs"), /^## Reference$/m)
})
