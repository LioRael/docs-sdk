import { mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { build } from "vite"
import solid from "@solidjs/vite-plugin"
import { createManifest, DocsError, documentMarkdown, sectionMarkdown, type Document } from "@docs-sdk/core"
import { capture, digest, type Snapshot } from "./project.ts"

type Render = typeof import("../site/render.tsx").htmlPage
export async function withWeb(root: string, snapshot: Snapshot, callback:
  (web: { render: Render; assets: { script: string; styles: string[] }; output: string; examples: Set<string> }) => Promise<void>) {
  await mkdir(resolve(root, ".docs-sdk"), { recursive: true })
  const stage = await mkdtemp(resolve(root, ".docs-sdk/build-"))
  const output = join(stage, "public")
  const server = join(stage, "server")
  try {
    const common = { root, configFile: false as const, logLevel: "silent" as const, publicDir: false as const }
    await build({ ...common, plugins: [solid()], build: {
      outDir: server, ssr: "site/render.tsx", minify: false,
    } })
    const { htmlPage }: { htmlPage: Render } = await import(pathToFileURL(join(server, "render.js")).href)
    await build({ ...common, plugins: [solid()], build: {
      outDir: output, manifest: true, rolldownOptions: { input: resolve(root, "site/client.tsx") },
    } })
    const assetManifest = JSON.parse(await readFile(join(output, ".vite/manifest.json"), "utf8"))
    const script = "/" + assetManifest["site/client.tsx"].file
    const css = snapshot.files.get("site/style.css")!
    const style = `/assets/docs-${css.revision.slice(0, 12)}.css`
    await writeFile(join(output, style), css.text)
    const examples = new Set<string>(Object.entries(assetManifest)
      .filter(([, value]) => (value as { isDynamicEntry?: boolean }).isDynamicEntry)
      .map(([file]) => file))
    await callback({ render: htmlPage, assets: { script, styles: [style] }, output, examples })
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}

export async function writeOutputs(output: string, documents: Document[], revision: string,
  web: { render: Render; assets: { script: string; styles: string[] }; examples: Set<string> }) {
  const manifest = createManifest(documents, revision)
  async function write(file: string, contents: string) {
    const target = join(output, file)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, contents)
  }
  const html = new Map<string, string>()
  for (const [index, document] of documents.entries()) {
    for (const section of document.sections) {
      for (const { example } of section.artifacts) {
        if (example && !web.examples.has(example.source)) throw new DocsError(
          "DOCS_PROJECTION_MISSING", "No build target for the interactive Solid example.",
          { source: example.source, section: section.id, document: document.key },
        )
      }
    }
    const listed = manifest.documents[index]!
    const rendered = web.render(document, documents, revision, web.assets)
    html.set(document.key, rendered)
    await write(`${document.route}index.html`, rendered)
    await write(listed.markdown, documentMarkdown(document))
    for (const [position, section] of document.sections.entries())
      await write(listed.sections[position]!.markdown, sectionMarkdown(section))
  }
  await write("index.html", html.get(documents[0]!.key)!)
  await write("manifest.json", JSON.stringify(manifest, null, 2) + "\n")
  await write("llms.txt", ["# Docs SDK", "", ...manifest.documents.map(document =>
    `- [${document.title}](/${document.markdown})`), ""].join("\n"))
  return html
}

export async function publish(root: string, snapshot: Snapshot, documents: Document[]) {
  const revision = digest(JSON.stringify([snapshot.revision, documents]))
  await withWeb(root, snapshot, async web => {
    await writeOutputs(web.output, documents, revision, web)
    if ((await capture(root)).revision !== snapshot.revision) throw new Error("Sources changed during build. Retry.")
    const dist = resolve(root, "dist")
    const versions = join(dist, "revisions")
    await mkdir(versions, { recursive: true })
    const target = join(versions, revision)
    try {
      await rename(web.output, target)
    } catch (error) {
      if (!["EEXIST", "ENOTEMPTY"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error
    }
    const next = join(dist, `.site-${process.pid}-${Date.now()}`)
    await symlink(`revisions/${revision}`, next, "dir")
    try {
      await rename(next, join(dist, "site"))
    } finally {
      await rm(next, { force: true })
    }
  })
  return { buildRevision: revision, documents: documents.length, directory: "dist/site" }
}
