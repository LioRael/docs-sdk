import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"
import { diffSemanticIndexes } from "@docs-sdk-dev/core"
import type { DocumentationEventData } from "@docs-sdk-dev/core/events"
import { digest } from "./digest.js"
import type { PublicationRecord } from "./publications.js"

export async function publicationDocumentChanges(
  root: string,
  before: PublicationRecord,
  after: PublicationRecord,
): Promise<DocumentationEventData["document.changed"][]> {
  async function index(record: PublicationRecord) {
    const directory = join(root, "dist/revisions", record.buildRevision)
    const publication = await openPinnedReader(record.inventoryRevision, {
      sha256: digest,
      readBytes: (path) => readFile(join(directory, path)),
    })
    const pointer = publication.manifest.semantic
    return pointer?.schemaVersion === 2
      ? createSemanticLoader(pointer, publication.readText, { digest }).loadAll()
      : undefined
  }
  const [previous, current] = await Promise.all([index(before), index(after)])
  if (!previous || !current) return []
  return diffSemanticIndexes(previous, current).documents.map((item) => ({
    change: item.change,
    subject: { document: item.entity, revision: after.buildRevision, context: item.context },
  }))
}
