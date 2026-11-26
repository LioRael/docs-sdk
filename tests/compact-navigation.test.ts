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
  return [...sidebar.matchAll(new RegExp(`href="/generated/${group}/page-\\d+/"`, "g"))].length
}

test("above 200 navigation links, a page lists only its own group's pages and links to the others", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/compact-"))
  try {
    await Promise.all(["content", "site", "package.json", "bun.lock"].map(file => cp(resolve(checkout, file), resolve(root, file), { recursive: true })))
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    await mkdir(resolve(root, "content/generated"), { recursive: true })
    const entries: string[] = []
    for (const [group, count] of [["a", 130], ["b", 130]] as const)
      for (let index = 0; index < count; index++) {
        await writeFile(resolve(root, `content/generated/${group}-${index}.md`), `Page ${index} of ${group}.\n`)
        entries.push(`  { scope: "generated/${group}", id: "page-${index}", title: "${group.toUpperCase()} ${index}", file: "content/generated/${group}-${index}.md" },`)
      }
    const definition = resolve(root, "content/project.ts")
    await writeFile(definition, (await readFile(definition, "utf8")).replace("export const pages = [", `export const pages = [\n${entries.join("\n")}`))
    const snapshot = await capture(root)
    const loaded = await loadProject(root, snapshot)
    await publish(root, snapshot, await project(snapshot, loaded).compile(), { site: loaded.site, redirects: loaded.redirects })

    const page = await readFile(resolve(root, "dist/site/generated/a/page-5/index.html"), "utf8")
    assert.equal(links(page, "a"), 130, "the current group is listed in full")
    assert.equal(links(page, "b"), 1, "another group is one link")
    assert.match(page, /<div class="nav-group" data-collapsed><p><a href="\/generated\/b\/page-0\/">B<\/a><\/p><\/div>/)
    assert.match(page, /aria-current="page" href="\/generated\/a\/page-5\/"/)
    const guide = await readFile(resolve(root, "dist/site/guide/getting-started/index.html"), "utf8")
    assert.deepEqual([links(guide, "a"), links(guide, "b")], [1, 1], "a page outside both groups links to each once")
    assert.match(guide, /aria-current="page" href="\/guide\/getting-started\/"/, "its own group stays listed")
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
