import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises"
import { dirname, join, relative, resolve, sep } from "node:path"
import { canonicalJson, createManifest, documentEntityId, sectionEntityId, encodeSemanticShards, documentMarkdown, sectionMarkdown } from "@docs-sdk-dev/core"
import { decodeDocumentModule, validateDocumentExports, type DocumentExport } from "@docs-sdk-dev/reader/node"
import { writeSectionMarkdown } from "./section-markdown.js"
import { sealArtifacts, verifyArtifacts } from "./artifacts.js"
import { validateSemantics } from "./web.js"
import { capture, digest, loadProject, project } from "./project.js"

/** Produce a pure-data, immutable release for an installed software package, without invoking a Web adapter. */
export async function publishDocumentation(options: {
  root: string
  /** Parent of content-addressed releases, e.g. the sidecar's docs/ directory. */
  output: string
  exports: Record<string, DocumentExport>
}) {
  const root = resolve(options.root)
  const output = resolve(options.output)
  const inside = relative(root, output)
  if (inside === "" || (!inside.startsWith(".." + sep) && inside !== ".." && !["dist", ".docs-sdk"].includes(inside.split(sep)[0]!)))
    throw new Error("Place releases in dist/, .docs-sdk/, or outside the source project.")
  const snapshot = await capture(root)
  const { name, version } = JSON.parse(snapshot.files.get("package.json")?.text ?? "{}")
  const module = decodeDocumentModule({ schemaVersion: 1, software: { name, version }, exports: options.exports })
  const projectDefinition = await loadProject(root, snapshot)
  const compiled = await project(snapshot, projectDefinition).compile()
  const { index } = validateSemantics(compiled, projectDefinition)
  const targets = Object.values(module.exports).filter((target): target is Extract<DocumentExport, { scope: string }> => "scope" in target)
  const entities = new Set(Object.values(module.exports).flatMap(target => "entity" in target ? [target.entity] : []))
  const documents = compiled.flatMap(document => {
    const matching = targets.filter(target => target.scope === document.identity.scope && target.id === document.identity.id)
    if (!matching.length) return []
    if (matching.some(target => target.section === undefined)) return [document]
    return [{ ...document, sections: document.sections.filter(section => matching.some(target => target.section === section.id)) }]
  })
  const publishesFacts = entities.size > 0
  if (publishesFacts) for (const document of documents) {
    entities.add(documentEntityId(document.identity))
    for (const section of document.sections) entities.add(sectionEntityId(document.identity, section.id))
  }
  const exported = index.entities.filter(entity => entities.has(entity.id))
  for (const id of entities) if (!exported.some(entity => entity.id === id)) throw new Error(`Missing public entity ${id}.`)
  const semantic = publishesFacts ? encodeSemanticShards({ schemaVersion: 1, entities: exported,
    relations: index.relations.filter(edge => entities.has(edge.source) && entities.has(edge.target)) }, { digest }) : undefined
  const examples = exported.filter(entity => entity.type === "example").flatMap(entity => entity.variants)
  const receipts = projectDefinition.providerReceipts?.filter(receipt => receipt.inputs.length > 0 && examples.some(example =>
    example.provenance.some(source => receipt.id === "example-runtime:" + source.source && receipt.revision === "v1:" + source.revision)
    && receipt.inputs.every(input => example.provenance.some(source => source.source === input.source && source.revision === input.revision))))
  const revision = digest(canonicalJson([module, documents, semantic?.pointer.revision ?? null, receipts ?? []]))
  const manifest = createManifest(documents, revision)
  if (receipts?.length) manifest.providers = receipts
  if (semantic) manifest.semantic = semantic.pointer
  validateDocumentExports(module, manifest)
  await mkdir(output, { recursive: true })
  const stage = await mkdtemp(join(output, ".publish-"))
  try {
    const write = async (path: string, text: string) => {
      const filename = resolve(stage, path)
      if (!filename.startsWith(stage + sep)) throw new Error("Invalid publication path.")
      await mkdir(dirname(filename), { recursive: true })
      await writeFile(filename, text, { flag: "wx" })
    }
    for (const [i, doc] of documents.entries()) {
      const entry = manifest.documents[i]!
      await write(entry.markdown, documentMarkdown(doc))
      for (const [j, section] of doc.sections.entries()) await writeSectionMarkdown(entry.sections[j]!, sectionMarkdown(section), write)
    }
    for (const shard of semantic?.files ?? []) await write(shard.path, shard.text)
    await write("module.json", canonicalJson(module) + "\n")
    await write("manifest.json", canonicalJson(manifest) + "\n")
    const { revision: inventoryRevision } = await sealArtifacts(stage, revision)
    const directory = join(output, inventoryRevision)
    try { await rename(stage, directory) }
    catch (error) {
      if (!["EEXIST", "ENOTEMPTY"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error
      await verifyArtifacts(directory, inventoryRevision)
    }
    return { directory, software: module.software, inventoryRevision, buildRevision: revision }
  } finally { await rm(stage, { recursive: true, force: true }) }
}
