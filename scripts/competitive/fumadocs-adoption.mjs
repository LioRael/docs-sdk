/** Run from a built SDK checkout with a local clone containing the pinned Fumadocs revision. */
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"

const revision = "794a87cef5cef0c130a207d64fcd0c79a1fd5516"
const slug = "fumadocs-page-history"
const source = "apps/docs/content/docs/(framework)/[framework]/community/" + slug + ".mdx"
const markdown = execFileSync("git", ["show", revision + ":" + source], {
  cwd: resolve(process.argv[2]),
})
const root = await mkdtemp(join(tmpdir(), "docs-adoption-"))
const host = join(root, "host"),
  dependency = join(root, "dependency")
const cli = resolve("packages/cli/dist/cli.js")
/** @param {...string} args */
const site = (...args) =>
  /** @type {unknown} */ (
    JSON.parse(execFileSync(process.execPath, [cli, ...args, "--root", host], { encoding: "utf8" }))
  )
const route = "/docs/next/community/" + slug
try {
  for (const project of [host, dependency]) {
    await mkdir(project)
    await symlink(resolve("node_modules"), join(project, "node_modules"), "dir")
  }
  await mkdir(join(host, "content/docs/next/community"), { recursive: true })
  await writeFile(join(host, "content/docs/next/community", slug + ".mdx"), markdown)
  await writeFile(
    join(host, "register.mjs"),
    'import {register} from "fumadocs-mdx/node"; register({outDir:".source"})',
  )
  await writeFile(
    join(host, "render.mjs"),
    `
import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loader } from "fumadocs-core/source"
import { defineDocs } from "fumadocs-mdx/macro"
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"
const docs = defineDocs({dir:"content/docs"})
const source = loader(docs.toFumadocsSource(), {baseUrl:"/docs"})
const page = source.getPages()[0]
const components = {
  CodeBlockTabs: ({children}) => h("div", null, children),
  CodeBlockTabsList: ({children}) => h("div", null, children),
  CodeBlockTabsTrigger: ({children}) => h("span", null, children),
  CodeBlockTab: ({children, value}) => h("section", { "aria-label": value }, children),
}
const body = renderToStaticMarkup(h(page.data.body, { components }))
let supplement = ""
if (process.argv[2]) {
  const module = await discoverDocumentation(process.argv[2], "reading-companion")
  const article = await module.readExport("companion")
  if (article.status !== "exact" || article.kind !== "markdown") throw Error("Missing public reading companion.")
  supplement = renderToStaticMarkup(h("aside", null, article.value.markdown))
}
console.log(JSON.stringify({route:page.url,title:page.data.title,description:page.data.description,toc:page.data.toc.map(h=>h.url),
  html:body,hostHtml:body+supplement,tree:source.pageTree}))
`,
  )
  /**
   * @typedef {{
   *   route: string, title: string, description: string, toc: string[],
   *   html: string, hostHtml: string, tree: unknown
   * }} RenderedPage
   * @param {string} [directory]
   */
  function render(directory) {
    return /** @type {RenderedPage} */ (
      JSON.parse(
        execFileSync(
          process.execPath,
          ["--import", "./register.mjs", "render.mjs", ...(directory ? [directory] : [])],
          { cwd: host, encoding: "utf8" },
        ),
      )
    )
  }
  const original = render()
  assert.equal(original.route, route)
  assert.equal(original.title, "Page History")
  assert.ok(original.toc.includes("#setup"))
  await mkdir(join(dependency, "content/pages/guide"), { recursive: true })
  await writeFile(
    join(dependency, "package.json"),
    '{"name":"reading-companion","version":"1.0.0"}',
  )
  await writeFile(
    join(dependency, "content/pages/guide/companion.md"),
    "# Reading companion\n\nSee the Setup section for installation.",
  )
  async function install() {
    const release = await publishDocumentation({
      root: dependency,
      output: join(root, "releases"),
      exports: { companion: { scope: "guide", id: "companion" } },
    })
    const installed = join(root, release.inventoryRevision)
    await mkdir(join(installed, "docs"), { recursive: true })
    await rename(release.directory, join(installed, "docs", release.inventoryRevision))
    await writeFile(
      join(installed, "package.json"),
      JSON.stringify({
        ...release.software,
        docsSdk: {
          schemaVersion: 1,
          distribution: "embedded",
          inventoryRevision: release.inventoryRevision,
        },
      }),
    )
    return installed
  }
  const adopted = render(await install())
  assert.ok(adopted.hostHtml.includes("See the Setup section"))
  await rm(join(dependency, "content/pages/guide/companion.md"))
  await writeFile(join(dependency, "headings.json"), JSON.stringify(original.toc))
  await writeFile(
    join(dependency, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"
export default {collections: [{id:"guide",from:defineSource({ load: async ({read}) => {
    const input = await read("headings.json")
    return { records: await ([{id:"companion",title:"Reading companion",data:JSON.parse(input.text),source:"headings.json"}]) }
  } }),template:{id:"outline",source:"docs.config.ts",sections:[{id:"anchors",build:({data})=>({markdown:data.map(anchor=>"- "+anchor).join("\\n")})}]}}]}`,
  )
  const enhanced = render(await install())
  for (const item of [adopted, enhanced]) {
    assert.equal(item.html, original.html)
    assert.equal(item.route, original.route)
    assert.deepEqual(item.tree, original.tree)
  }
  for (const anchor of original.toc)
    assert.ok(enhanced.hostHtml.slice(original.html.length).includes(anchor))
  const flags = ["migrate", "fumadocs", "content/docs", "--scope", "docs", "--source-base", "/docs"]
  const preview = /** @type {{ planRevision: string }} */ (site(...flags, "--preview"))
  site(...flags, "--write", "--expected-plan", preview.planRevision)
  site("build")
  const output = join(host, "dist/site")
  const manifest = /** @type {import("@docs-sdk-dev/reader").Manifest} */ (
    JSON.parse(await readFile(join(output, "manifest.json")))
  )
  const page = manifest.documents.find((page) => page.route === route + "/")
  assert.equal(page.title, original.title)
  assert.equal(page.description, original.description)
  const html = await readFile(join(output, page.route, "index.html"), "utf8")
  for (const anchor of original.toc)
    assert.ok(html.includes('id="' + anchor.slice(1) + '"'), anchor)
  assert.deepEqual(
    await readFile(join(host, "content/docs/next/community", slug + ".mdx")),
    markdown,
  )
  console.log(
    JSON.stringify({
      revision,
      source,
      route,
      title: original.title,
      anchors: original.toc,
      migrationPlan: preview.planRevision,
    }),
  )
} finally {
  await rm(root, { recursive: true, force: true })
}
