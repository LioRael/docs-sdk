import { readFile, realpath } from "node:fs/promises"
import { resolve } from "node:path"
import { DocsError, type Manifest } from "@docs-sdk-dev/core"
import { createSemanticLoader, diffArtifacts, diffSemanticIndexes, openPinnedReader } from "@docs-sdk-dev/core/reader"
import { verifyArtifacts } from "./artifacts.js"
import { digest } from "./project.js"

async function readBuild(directory: string, pin?: string) {
  const root = await realpath(directory)
  const { inventory, revision } = await verifyArtifacts(root, pin)
  const reader = await openPinnedReader(revision, { readBytes: path => readFile(resolve(root, path)), sha256: digest })
  const pointer = reader.manifest.semantic
  if (!pointer) throw new DocsError("DOCS_SEMANTIC_MISSING", "The verified publication has no semantic index.")
  const index = await createSemanticLoader(pointer, reader.readText, { digest }).loadAll()
  return { inventory, revision, manifest: reader.manifest, index }
}

function routeChanges(before: Manifest, after: Manifest) {
  function compare(previous: Map<string, string>, current: Map<string, string>) {
    return [...new Set([...previous.keys(), ...current.keys()])].sort().flatMap(key => {
      const from = previous.get(key), to = current.get(key)
      return from === to ? [] : [{ key, before: from ?? null, after: to ?? null }]
    })
  }
  const pages = (manifest: Manifest) => new Map(manifest.documents.map(page => [page.key, page.route]))
  const redirects = (manifest: Manifest) => new Map(manifest.redirects?.map(redirect => [redirect.from, redirect.to]))
  return { pages: compare(pages(before), pages(after)), redirects: compare(redirects(before), redirects(after)) }
}

/** Compare finished publications, including the exact outputs the semantic model does not represent. */
export async function diffPublications(root: string, options: { against: string; baselinePin?: string; currentPin?: string }) {
  const [before, after] = await Promise.all([
    readBuild(resolve(root, options.against), options.baselinePin),
    readBuild(resolve(root, "dist/site"), options.currentPin),
  ])
  return {
    baseline: { buildRevision: before.inventory.buildRevision, inventoryRevision: before.revision },
    current: { buildRevision: after.inventory.buildRevision, inventoryRevision: after.revision },
    artifacts: diffArtifacts(before.inventory, after.inventory),
    routes: routeChanges(before.manifest, after.manifest),
    semantic: diffSemanticIndexes(before.index, after.index),
  }
}
