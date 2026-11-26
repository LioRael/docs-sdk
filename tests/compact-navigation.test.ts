import test from "node:test"
import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { capture, loadProject, project } from "../packages/cli/src/project.ts"
import { publish } from "../packages/cli/src/web.ts"

/** Links to a group's pages in the page's navigation (the sidebar), not in its pager or content. */
const links = (html: string, group: string) => {
  // The sidebar holds the groups twice (open for wide screens, behind Menu for phones); count one copy.
  const sidebar = /<div class="nav-desktop">[^]*?<details class="nav-mobile">/.exec(html)?.[0] ?? ""
  return [...sidebar.matchAll(new RegExp(`href="/generated-${group}/page-\\d+/"`, "g"))].length
}

test("with sidebar \"section\", a page lists only its own section's pages and links to the others", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/compact-"))
  try {
    await Promise.all(["content", "site", "package.json", "bun.lock", "packages/cli/src"].map(file => cp(resolve(checkout, file), resolve(root, file), { recursive: true })))
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    await mkdir(resolve(root, "content/generated"), { recursive: true })
    const entries: string[] = []
    for (const [group, count] of [["a", 130], ["b", 130]] as const)
      for (let index = 0; index < count; index++) {
        await writeFile(resolve(root, `content/generated/${group}-${index}.md`), `Page ${index} of ${group}.\n`)
        entries.push(`  { scope: "generated-${group}", id: "page-${index}", title: "${group.toUpperCase()} ${index}", file: "content/generated/${group}-${index}.md" },`)
      }
    const definition = resolve(root, "content/project.ts")
    await writeFile(definition, (await readFile(definition, "utf8")).replace("export const pages = [", `export const pages = [\n${entries.join("\n")}`)
      .replace("navigation: { titles:", 'navigation: { sidebar: "section", titles:'))
    const snapshot = await capture(root)
    const loaded = await loadProject(root, snapshot)
    await publish(root, snapshot, await project(snapshot, loaded).compile(), { site: loaded.site, redirects: loaded.redirects })

    const page = await readFile(resolve(root, "dist/site/generated-a/page-5/index.html"), "utf8")
    assert.equal(links(page, "a"), 130, "the current group is listed in full")
    assert.equal(links(page, "b"), 1, "another group is one link")
    assert.match(page, /<div class="nav-group" data-collapsed><p><a href="\/generated-b\/page-0\/">Generated b<\/a><\/p><\/div>/)
    assert.match(page, /aria-current="page" href="\/generated-a\/page-5\/"/)
    const guide = await readFile(resolve(root, "dist/site/guide/getting-started/index.html"), "utf8")
    assert.deepEqual([links(guide, "a"), links(guide, "b")], [1, 1], "a page outside both groups links to each once")
    assert.match(guide, /aria-current="page" href="\/guide\/getting-started\/"/, "its own group stays listed")

    // Without the setting nothing is collapsed, however many links: the project chooses, not a threshold.
    await writeFile(definition, (await readFile(definition, "utf8")).replace('sidebar: "section", ', ""))
    const plain = await capture(root)
    const unset = await loadProject(root, plain)
    await publish(root, plain, await project(plain, unset).compile(), { site: unset.site, redirects: unset.redirects })
    const everything = await readFile(resolve(root, "dist/site/generated-a/page-5/index.html"), "utf8")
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
    await Promise.all(["content", "site", "package.json", "bun.lock", "packages/cli/src"].map(file => cp(resolve(checkout, file), resolve(root, file), { recursive: true })))
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    await mkdir(resolve(root, "content/nested"), { recursive: true })
    const pages = [["reference/api/pets", "list-pets", "List pets"], ["reference/api/pets", "get-pet", "Get a pet"], ["reference/api/store", "order", "Order"]]
    for (const [, id] of pages) await writeFile(resolve(root, `content/nested/${id}.md`), `About ${id}.\n`)
    const definition = resolve(root, "content/project.ts")
    await writeFile(definition, (await readFile(definition, "utf8")).replace("export const pages = [",
      `export const pages = [\n${pages.map(([scope, id, title]) => `  { scope: "${scope}", id: "${id}", title: "${title}", file: "content/nested/${id}.md" },`).join("\n")}`))
    const snapshot = await capture(root)
    const loaded = await loadProject(root, snapshot)
    await publish(root, snapshot, await project(snapshot, loaded).compile(), { site: loaded.site, redirects: loaded.redirects })

    const html = await readFile(resolve(root, "dist/site/reference/api/pets/get-pet/index.html"), "utf8")
    const sidebar = /<div class="nav-desktop">[^]*?<details class="nav-mobile">/.exec(html)![0]
    assert.match(sidebar, /<details class="nav-folder" open><summary>Api<\/summary><details class="nav-folder" open><summary>Pets<\/summary>/)
    assert.match(sidebar, /<a href="\/reference\/api\/pets\/list-pets\/">List pets<\/a><a aria-current="page" href="\/reference\/api\/pets\/get-pet\/">Get a pet<\/a>/)
    assert.match(sidebar, /<details class="nav-folder"><summary>Store<\/summary><a href="\/reference\/api\/store\/order\/">Order<\/a><\/details>/, "off the path: closed")
    const tabs = /<nav aria-label="Primary">([^]*?)<\/nav>/.exec(html)![1]!
    assert.deepEqual([...tabs.matchAll(/>([^<]+)<\/a>/g)].map(match => match[1]), ["Sample API", "Guide", "CLI", "Sample components", "Sample releases"])
    assert.match(tabs, /<a aria-current="true" href="[^"]+">Sample API<\/a>/, "the project's title names the section")
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("site.navigation is checked: sidebar is all or section", async () => {
  const { siteSidebar } = await import("../packages/cli/src/web.ts")
  assert.deepEqual([siteSidebar(undefined), siteSidebar({ navigation: {} }), siteSidebar({ navigation: { sidebar: "section" } })], ["all", "all", "section"])
  for (const navigation of [{ sidebar: "folders" }, { side: "all" }, "section", null])
    assert.throws(() => siteSidebar({ navigation }), { code: "DOCS_SITE_INVALID", message: /sidebar: "all" or "section"/ }, JSON.stringify(navigation))
})

test("site.navigation.titles names scopes in the navigation and llms.txt", async () => {
  const { siteNavigationTitles } = await import("../packages/cli/src/web.ts")
  assert.equal(siteNavigationTitles({}), undefined)
  assert.deepEqual(siteNavigationTitles({ navigation: { titles: { reference: " API " } } }), { reference: "API" })
  for (const titles of [["API"], { reference: "" }, { reference: 3 }, "API", null])
    assert.throws(() => siteNavigationTitles({ navigation: { titles } }), { code: "DOCS_SITE_INVALID" }, JSON.stringify(titles))
  const { llmsText } = await import("@docs-sdk-dev/core")
  const manifest = { documents: [{ identity: { scope: "reference", id: "a", dimensions: {} }, title: "A", markdown: "content/a.md" }] }
  assert.match(llmsText(manifest as never, "Docs", { reference: "API" }), /^## API$/m)
  assert.match(llmsText(manifest as never, "Docs"), /^## Reference$/m)
})
