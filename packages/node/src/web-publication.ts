import { mkdir, rename, rm, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { randomUUID } from "node:crypto"
import { createManifest, searchRecords, indexSearchRecords, type Document } from "@docs-sdk-dev/core"
import type { Manifest } from "@docs-sdk-dev/reader"
import { captureExpected, loadProject, project } from "./project.js"
import { publishDimensions } from "./published-dimensions.js"
import { checkSite, publicationOptions, validateSemantics } from "./web.js"

export interface WebPublication {
  manifest: Manifest
  documents: Document[]
  search: ReturnType<typeof indexSearchRecords>
}

export async function compileWebPublication(root: string, expectedSnapshot?: string): Promise<WebPublication> {
  const snapshot = await captureExpected(root, expectedSnapshot)
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition, undefined, undefined, undefined, { renderPlan: true }).compile()
  validateSemantics(documents, publicationOptions(definition))
  const redirects = checkSite(documents, definition.redirects, undefined, definition)
  const manifest = createManifest(documents, snapshot.revision)
  publishDimensions(manifest, definition)
  if (redirects.length) manifest.redirects = redirects
  if (definition.site?.outline) manifest.outlineView = definition.site.outline
  return { manifest, documents, search: indexSearchRecords(searchRecords(documents)) }
}

export async function writeWebPublication(root: string, output = ".docs-sdk/web-publication.json", expectedSnapshot?: string) {
  const file = resolve(root, output)
  const publication = await compileWebPublication(root, expectedSnapshot)
  await mkdir(dirname(file), { recursive: true })
  const staged = file + "." + randomUUID()
  try {
    await writeFile(staged, JSON.stringify(publication), { flag: "wx", mode: 0o600 })
    await rename(staged, file)
  } finally {
    await rm(staged, { force: true })
  }
  return { file, documents: publication.documents.length, buildRevision: publication.manifest.buildRevision }
}
