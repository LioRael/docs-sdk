import assert from "node:assert/strict"
import { appendFile, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { gzipSync } from "node:zlib"

const [checkoutArgument = ".", sizeArgument = "100", mode = "markdown", runsArgument = "3"] =
  process.argv.slice(2)
const checkout = resolve(checkoutArgument)
const size = Number(sizeArgument),
  runs = Number(runsArgument)
assert.ok(Number.isSafeInteger(size) && size >= 4, "Use at least four pages")
assert.ok(Number.isSafeInteger(runs) && runs >= 1, "Use at least one sample")
assert.ok(mode === "markdown" || mode === "mixed", "Select markdown or mixed")
const { createDevBuilder } = await import(
  pathToFileURL(join(checkout, "packages/site/dist/dev-builder.js")).href
)
const { parse } = createRequire(join(checkout, "packages/node/package.json"))("acorn")

const samples = []
for (let attempt = 0; attempt < runs; attempt++) {
  const root = await mkdtemp(join(tmpdir(), "docs-bench-authoring-"))
  try {
    const folder = join(root, "content/pages/guide")
    await mkdir(folder, { recursive: true })
    await writeFile(join(root, "package.json"), '{"private":true,"type":"module"}')
    await symlink(join(checkout, "node_modules"), join(root, "node_modules"), "dir")
    const fragment = join(folder, "_fragments/summary.ts")
    if (mode === "mixed") {
      await mkdir(join(folder, "_fragments"))
      await writeFile(fragment, 'export const summary = "A guide to configuring feature 1."')
    }
    for (let index = 0; index < size; index++) {
      const title = "Feature " + index
      const summary = "A guide to configuring feature " + index + "."
      const markdown = `# ${title}\n\n## Configure\n\n${summary}\n`
      if (mode === "mixed" && index % 4 === 1) {
        await writeFile(
          join(folder, `feature-${index}.ts`),
          [
            'import { content } from "@docs-sdk-dev/core/content"',
            ...(index === 1
              ? ['import { summary } from "./_fragments/summary"']
              : [`const summary = ${JSON.stringify(summary)}`]),
            `export const meta = { title: ${JSON.stringify(title)} }`,
            'export default content.group([content.heading("Configure"), content.paragraph(summary)])',
          ].join("\n"),
        )
      } else if (mode === "mixed" && (index === 2 || index === 3)) {
        await writeFile(
          join(folder, `feature-${index}.tsx`),
          [
            `export const meta = { title: ${JSON.stringify(title)} }`,
            `export const projection = { markdown: ${JSON.stringify(markdown.slice(markdown.indexOf("##")))} }`,
            ...(index === 3 ? ["export const interactive = true"] : []),
            `export default function Page() { return <><h2 id="configure">Configure</h2><p>${summary}</p></> }`,
          ].join("\n"),
        )
      } else {
        await writeFile(join(folder, `feature-${index}.md`), markdown)
      }
    }

    const build = createDevBuilder(root)
    async function measure() {
      const start = performance.now()
      const { event } = await build()
      assert.equal(event.type, "built", JSON.stringify(event))
      assert.equal(event.documents, size)
      return {
        ms: Math.round(performance.now() - start),
        webCache: event.webCache,
        pages: event.pages,
      }
    }
    async function inspect(index) {
      const published = join(root, "dist/site")
      const route = `guide/feature-${index}`
      const html = await readFile(join(published, route, "index.html"), "utf8")
      const markdown = await readFile(join(published, "content", route, "index.md"), "utf8")
      assert.ok(markdown.includes(`A guide to configuring feature ${index}.`))
      assert.match(html, /id="configure"/)
      const hrefs = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map(
        (match) => match[1],
      )
      const loaded = new Set()
      let bytes = 0
      async function visit(href) {
        if (loaded.has(href)) return
        loaded.add(href)
        const file = await readFile(join(published, href))
        bytes += gzipSync(file).length
        const modules = parse(file.toString("utf8"), {
          ecmaVersion: "latest",
          sourceType: "module",
        }).body
        for (const { source } of modules)
          if (source?.value.startsWith(".") || source?.value.startsWith("/assets/"))
            await visit(new URL(source.value, "https://site.invalid" + href).pathname)
      }
      for (const href of hrefs) await visit(href)
      return {
        initialJsGzipBytes: bytes,
        initialScripts: loaded.size,
        activatesNativeView: html.includes("data-docs-native-module="),
      }
    }
    const cold = await measure()
    const warm = await measure()
    await appendFile(join(folder, "feature-0.md"), "\nUpdated setup instructions.\n")
    const edit = await measure()
    let importedEdit
    if (mode === "mixed") {
      await writeFile(
        fragment,
        'export const summary = "A guide to configuring feature 1. Revised imported data."',
      )
      importedEdit = await measure()
      assert.match(
        await readFile(join(root, "dist/site/content/guide/feature-1/index.md"), "utf8"),
        /Revised imported data/,
      )
    }
    samples.push({
      cold,
      warm,
      edit,
      ...(mode === "mixed"
        ? {
            importedEdit,
            markdown: await inspect(0),
            typescript: await inspect(1),
            nativeStatic: await inspect(2),
            nativeInteractive: await inspect(3),
          }
        : { markdown: await inspect(0) }),
    })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}
console.log(JSON.stringify({ checkout, size, mode, node: process.version, samples }, null, 2))
