import { readFile, realpath } from "node:fs/promises"
import { isAbsolute, relative, resolve, sep } from "node:path"
import { DocsError } from "@docs-sdk-dev/core"
import {
  createReader,
  createSemanticLoader,
  factContext,
  openPinnedReader,
  type Manifest,
} from "@docs-sdk-dev/reader"
import { createSearch, type SearchIndex } from "@docs-sdk-dev/reader/search"
import { digest } from "@docs-sdk-dev/node/internal/artifacts"

import { agentSearchRanking } from "./agent-search-ranking.js"
import { type Host } from "./operations-contracts.js"
import { type SemanticPins } from "./operations-schemas.js"

// Compare the actual bytes on each read. A rebuild or an edit in place must not
// reuse a manifest merely because its path or its claimed revision matches.
let localManifest: { bytes: Buffer; manifest: Manifest } | undefined
async function readLocalManifest(readBytes: (path: string) => Promise<Buffer>) {
  const bytes = await readBytes("manifest.json")
  if (localManifest?.bytes.equals(bytes)) return localManifest.manifest
  const manifest = JSON.parse(bytes.toString("utf8")) as Manifest
  localManifest = { bytes, manifest }
  return manifest
}

export async function published(
  root: string,
  expectedBuildRevision?: string,
  expectedInventoryRevision?: string,
) {
  const directory = await realpath(resolve(root, "dist/site")).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error
      throw new DocsError("DOCS_BUILD_MISSING", "Build the project before reading it.")
    },
  )
  const dist = resolve(await realpath(root), "dist")
  const local = relative(dist, directory).split(sep).join("/")
  if (local !== "site" && !/^revisions\/[a-f0-9]{64}$/.test(local))
    throw new DocsError(
      "DOCS_ARTIFACT_INTEGRITY",
      "The active publication must be a directory inside dist.",
    )
  const artifactPath = async (file: string) => {
    const path = await realpath(resolve(directory, file))
    const child = relative(directory, path)
    if (!child || child === ".." || child.startsWith(".." + sep) || isAbsolute(child))
      throw new DocsError("DOCS_ARTIFACT_INTEGRITY", "Artifact resolves outside the publication.", {
        source: file,
      })
    return path
  }
  const readBytes = async (file: string) => readFile(await artifactPath(file))
  const readText = async (file: string) => (await readBytes(file)).toString("utf8")
  const publication =
    expectedInventoryRevision === undefined
      ? { manifest: await readLocalManifest(readBytes), readText, readBytes }
      : await openPinnedReader(expectedInventoryRevision, { sha256: digest, readBytes })
  const { manifest } = publication
  if (expectedBuildRevision !== undefined && manifest.buildRevision !== expectedBuildRevision)
    throw new DocsError(
      "DOCS_BUILD_REVISION",
      "The published build differs from the expected revision.",
      { field: "input.expectedBuildRevision" },
    )
  return { directory, artifactPath, ...publication }
}

/** The publication a read operation consults: the host's source when it has one, otherwise the local build. */
export async function publicationFor(
  host: Host,
  expectedBuildRevision?: string,
  expectedInventoryRevision?: string,
) {
  if (!host.publication)
    return published(host.root, expectedBuildRevision, expectedInventoryRevision)
  const publication = await host.publication.open(expectedInventoryRevision)
  if (
    expectedBuildRevision !== undefined &&
    publication.manifest.buildRevision !== expectedBuildRevision
  )
    throw new DocsError(
      "DOCS_BUILD_REVISION",
      "The published build differs from the expected revision.",
      { field: "input.expectedBuildRevision" },
    )
  return publication
}

/** The inventory a read was verified against: the caller's pin, or the one a verifying source opened. */
export const verifiedInventory = (publication: object, expectedInventoryRevision?: string) =>
  expectedInventoryRevision ??
  ("inventoryRevision" in publication && typeof publication.inventoryRevision === "string"
    ? publication.inventoryRevision
    : undefined)

export async function semantic(
  host: Host,
  { expectedRevision, expectedBuildRevision, expectedInventoryRevision }: SemanticPins,
) {
  const publication = await publicationFor(host, expectedBuildRevision, expectedInventoryRevision)
  const { manifest, readText } = publication
  if (manifest.semantic?.schemaVersion !== 2)
    throw new DocsError(
      "DOCS_SEMANTIC_MISSING",
      "This build has no sharded semantic index. Rebuild with this version.",
    )
  const reader = createSemanticLoader(manifest.semantic, readText, { digest })
  if (expectedRevision !== undefined && reader.revision !== expectedRevision)
    throw new DocsError(
      "DOCS_SEMANTIC_REVISION",
      "The published semantic index differs from the expected revision.",
      { field: "input.expectedRevision" },
    )
  const inventoryRevision = verifiedInventory(publication, expectedInventoryRevision)
  const receipt = {
    revision: reader.revision,
    ...(inventoryRevision !== undefined && { inventoryRevision }),
  }
  return { reader, receipt, factContext: factContext.bind(null, createReader(manifest, readText)) }
}

/** The last ranked index, keyed by its content digest, so a long-lived host parses an unchanged index once. */
let rankedIndex:
  { revision: string; entries: number; search: ReturnType<typeof createSearch> } | undefined

export async function searchIndex(
  host: Host,
  expectedBuildRevision?: string,
  expectedInventoryRevision?: string,
) {
  const publication = await publicationFor(host, expectedBuildRevision, expectedInventoryRevision)
  const { manifest } = publication
  if (!manifest.search)
    throw new DocsError(
      "DOCS_SEARCH_MISSING",
      "This build has no search index. Rebuild with this version.",
    )
  const { path, revision, entries } = manifest.search
  const invalid = (message: string) =>
    new DocsError("DOCS_SEARCH_INVALID", message, { source: path })
  if (
    typeof path !== "string" ||
    /[:\\?#%]/.test(path) ||
    path.split("/").some((part) => !part || part === "." || part === "..")
  )
    throw invalid("Expected a publication-relative search index path.")
  const readBytes = publication.readBytes(path)
  const bytes = await readBytes.catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") throw invalid("Published search index is missing.")
    throw error
  })
  // The publisher hashes the canonical JSON payload, then writes one final line feed.
  const payload = bytes.at(-1) === 10 ? bytes.subarray(0, -1) : bytes
  if (digest(payload) !== revision)
    throw invalid("Search index revision differs from the manifest.")
  if (rankedIndex?.revision !== revision) {
    let index: SearchIndex
    try {
      index = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(payload)) as SearchIndex
    } catch {
      throw invalid("Invalid published search index JSON.")
    }
    if (index?.schemaVersion !== 1 || !Array.isArray(index.entries))
      throw invalid("Search index schema or entry count differs from the manifest.")
    rankedIndex = {
      revision,
      entries: index.entries.length,
      search: createSearch(index, agentSearchRanking),
    }
  }
  if (rankedIndex.entries !== entries)
    throw invalid("Search index schema or entry count differs from the manifest.")
  const inventoryRevision = verifiedInventory(publication, expectedInventoryRevision)
  const receipt = {
    indexRevision: revision,
    buildRevision: manifest.buildRevision,
    ...(inventoryRevision !== undefined && { inventoryRevision }),
  }
  return { search: rankedIndex.search, receipt, path, manifest, readText: publication.readText }
}
