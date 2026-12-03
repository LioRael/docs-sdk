import { readFile, realpath } from "node:fs/promises"
import { join } from "node:path"
import { createHash } from "node:crypto"
import { decodeArtifactInventory, openPinnedReader } from "@docs-sdk-dev/core/reader"
import { decodeDocumentModule, validateDocumentExports } from "@docs-sdk-dev/reader/node"

const union = (items: Iterable<string>) =>
  [...new Set(items)]
    .sort()
    .map((item) => JSON.stringify(item))
    .join(" | ") || "never"

/** Declarations describe one published inventory. Callers still resolve context and verify bytes at runtime. */
export async function referenceTypes(directory: string, expectedRevision?: string) {
  directory = await realpath(directory)
  const readBytes = async (name: string) => {
    const path = join(directory, name)
    if ((await realpath(path)) !== path)
      throw new Error("Expected a regular artifact inside the publication: " + name)
    return readFile(path)
  }
  const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
  const inventoryBytes = await readBytes("artifacts.json")
  const revision = expectedRevision ?? sha256(inventoryBytes)
  const publication = await openPinnedReader(revision, {
    sha256,
    readBytes: (name) =>
      name === "artifacts.json" ? Promise.resolve(inventoryBytes) : readBytes(name),
  })
  const sections = new Map<string, Set<string>>()
  const dimensions = new Map<string, string>()
  for (const page of publication.manifest.documents) {
    const id = page.identity.scope + "/" + page.identity.id
    if (!dimensions.has(id)) {
      const { definitions } = publication.reader.context(page.identity)
      const fields = definitions.map(
        (axis) => JSON.stringify(axis.name) + "?: " + union(axis.values),
      )
      dimensions.set(id, fields.length ? "{ " + fields.join("; ") + " }" : "Record<string, never>")
    }
    const ids = sections.get(id) ?? new Set<string>()
    for (const section of page.sections) ids.add(section.id)
    sections.set(id, ids)
  }
  let names: string[] = []
  if (Object.hasOwn(decodeArtifactInventory(inventoryBytes).files, "module.json")) {
    const module = decodeDocumentModule(JSON.parse(await publication.readText("module.json")))
    validateDocumentExports(module, publication.manifest)
    names = Object.keys(module.exports)
  }
  return [
    "// Generated from a Docs SDK publication. Sections may vary by edition.",
    "export type InventoryRevision = " + JSON.stringify(revision),
    "export interface DocumentSections {",
    ...[...sections.keys()]
      .sort()
      .map((id) => "  " + JSON.stringify(id) + ": " + union(sections.get(id)!)),
    "}",
    "export type DocumentId = keyof DocumentSections",
    "export type SectionId<Id extends DocumentId> = DocumentSections[Id]",
    "export interface DocumentContexts {",
    ...[...sections.keys()]
      .sort()
      .map((id) => "  " + JSON.stringify(id) + ": " + dimensions.get(id)),
    "}",
    "export type DocumentContext<Id extends DocumentId> = DocumentContexts[Id]",
    "export type PublicExport = " + union(names),
    "",
  ].join("\n")
}
