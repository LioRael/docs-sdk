/** Run from the built SDK checkout with a local clone of the Fumadocs repository as the argument. */
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"

const revision = "794a87cef5cef0c130a207d64fcd0c79a1fd5516"
const upstream = resolve(process.argv[2])
const source = (path) => execFileSync("git", ["show", revision + ":" + path], { cwd: upstream })
const cli = resolve("packages/cli/dist/cli.js")
const root = await mkdtemp(join(tmpdir(), "docs-fumadocs-workspace-"))
try {
  await writeFile(join(root, "package.json"), source("package.json"))
  await writeFile(join(root, "pnpm-workspace.yaml"), source("pnpm-workspace.yaml"))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const members = []
  for (const folder of ["core", "typescript"]) {
    const directory = join(root, "packages", folder)
    const page = join(directory, "content/pages/guide")
    await mkdir(page, { recursive: true })
    const manifest = source("packages/" + folder + "/package.json")
    const pkg = /** @type {{ name: string, version: string, docsSdk?: unknown }} */ (
      JSON.parse(manifest)
    )
    const markdown = source("packages/" + folder + "/README.md")
    const title = markdown.toString().split("\n")[0].replace(/^# /, "")
    await writeFile(join(directory, "package.json"), manifest)
    await writeFile(join(page, "intro.md"), markdown)
    const release = await publishDocumentation({
      root: directory,
      output: join(directory, "dist"),
      exports: { overview: { scope: "guide", id: "intro" } },
    })
    await mkdir(join(directory, "docs"))
    await rename(release.directory, join(directory, "docs", release.inventoryRevision))
    pkg.docsSdk = {
      schemaVersion: 1,
      distribution: "embedded",
      inventoryRevision: release.inventoryRevision,
    }
    await writeFile(join(directory, "package.json"), JSON.stringify(pkg))
    const reader = await discoverDocumentation(directory, pkg.name)
    assert.equal(reader.status, "opened")
    const article = await reader.readExport("overview", {})
    assert.equal(article.status, "exact")
    assert.equal(article.value.title, title)
    members.push({
      name: pkg.name,
      version: pkg.version,
      title,
      revision: release.inventoryRevision,
    })
  }
  await writeFile(
    join(root, "docs.config.ts"),
    'export default { modules: [{ workspace: "packages/*" }] }',
  )
  execFileSync(process.execPath, [cli, "build", "--root", root])
  for (const member of members) {
    const route = member.name + "/overview"
    const html = await readFile(join(root, "dist/site", route, "index.html"), "utf8")
    assert.ok(html.includes(member.title))
  }
  console.log(JSON.stringify({ upstream: revision, members }, null, 2))
} finally {
  await rm(root, { recursive: true, force: true })
}
