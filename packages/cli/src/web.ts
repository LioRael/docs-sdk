import { mkdir, mkdtemp, rename, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { buildSemanticIndex, canonicalJson, createManifest, DocsError, documentMarkdown, sectionMarkdown, type Document } from "@docs-sdk-dev/core"
import { capture, digest, type Snapshot } from "./project.js"

type WebBuild = Awaited<ReturnType<typeof import("@docs-sdk-dev/solid").buildSite>>
export async function withWeb(root: string, snapshot: Snapshot,
  callback: (web: WebBuild & { output: string }) => Promise<void>) {
  let adapter: typeof import("@docs-sdk-dev/solid")
  try {
    adapter = await import("@docs-sdk-dev/solid")
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ERR_MODULE_NOT_FOUND"
      && error.message.startsWith("Cannot find package '@docs-sdk-dev/solid'")) {
      throw new DocsError("DOCS_WEB_ADAPTER_MISSING", "Install @docs-sdk-dev/solid to build or validate Web output.")
    }
    throw error
  }
  await mkdir(resolve(root, ".docs-sdk"), { recursive: true })
  const stage = await mkdtemp(resolve(root, ".docs-sdk/build-"))
  const output = join(stage, "public")
  try {
    const web = await adapter.buildSite(root, stage, snapshot.files.get("site/style.css")?.text)
    await callback({ ...web, output })
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}

export async function writeOutputs(output: string, documents: Document[], revision: string,
  web: WebBuild) {
  const manifest = createManifest(documents, revision)
  const { index, diagnostics } = buildSemanticIndex(documents, { digest })
  if (diagnostics.length) {
    const [first] = diagnostics
    throw new DocsError(first!.code, first!.message, { source: first!.source, document: first!.entity })
  }
  const semantic = canonicalJson(index)
  manifest.semantic = { schemaVersion: 1, index: "semantic.json", revision: digest(semantic),
    entities: index.entities.length, relations: index.relations.length }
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
  await write("semantic.json", semantic + "\n")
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
