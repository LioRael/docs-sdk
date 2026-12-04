import { readFile, realpath } from "node:fs/promises"
import { resolve } from "node:path"
import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { type Manifest } from "@docs-sdk-dev/reader"
import { createSemanticLoader, diffArtifacts, openPinnedReader } from "@docs-sdk-dev/reader"
import { diffSemanticIndexes } from "@docs-sdk-dev/core"
import { documentOrderDiffers, verifyArtifacts } from "@docs-sdk-dev/node/internal/publication"
import { digest } from "@docs-sdk-dev/node/internal/project"

async function readBuild(directory: string, pin?: string) {
  const root = await realpath(directory)
  return { root, ...(await verifyArtifacts(root, pin)) }
}

type Build = Awaited<ReturnType<typeof readBuild>>
type DiffSource = { against: string; baselinePin?: string; currentPin?: string }
function readPair(root: string, options: DiffSource) {
  return Promise.all([
    readBuild(resolve(root, options.against), options.baselinePin),
    readBuild(resolve(root, "dist/site"), options.currentPin),
  ])
}

const receipt = (build: Build) => ({
  buildRevision: build.inventory.buildRevision,
  inventoryRevision: build.revision,
})
const openBuild = (build: Build) =>
  openPinnedReader(build.revision, {
    readBytes: (path) => readFile(resolve(build.root, path)),
    sha256: digest,
  })

type PinnedBuild = Awaited<ReturnType<typeof openBuild>>

function readIndex(reader: PinnedBuild) {
  const pointer = reader.manifest.semantic
  if (!pointer)
    throw new DocsError("DOCS_SEMANTIC_MISSING", "The verified publication has no semantic index.")
  return createSemanticLoader(pointer, reader.readText, { digest }).loadAll()
}

async function semanticChanges(before: PinnedBuild, after: PinnedBuild) {
  const [oldIndex, newIndex] = await Promise.all([readIndex(before), readIndex(after)])
  const diff = diffSemanticIndexes(oldIndex, newIndex)
  return {
    ...diff,
    navigation:
      diff.navigation ||
      canonicalJson(before.manifest.navigationViews) !==
        canonicalJson(after.manifest.navigationViews) ||
      documentOrderDiffers(before.manifest.documents, after.manifest.documents),
  }
}

function routeChanges(before: Manifest, after: Manifest) {
  function compare(previous: Map<string, string>, current: Map<string, string>) {
    return [...new Set([...previous.keys(), ...current.keys()])].sort().flatMap((key) => {
      const from = previous.get(key),
        to = current.get(key)
      return from === to ? [] : [{ key, before: from ?? null, after: to ?? null }]
    })
  }
  const pages = (manifest: Manifest) =>
    new Map(manifest.documents.map((page) => [page.key, (manifest.basePath ?? "") + page.route]))
  const redirects = ({ basePath = "", redirects }: Manifest) =>
    new Map(
      redirects?.map(({ from, to }) => [basePath + from, to.startsWith("/") ? basePath + to : to]),
    )
  return {
    pages: compare(pages(before), pages(after)),
    redirects: compare(redirects(before), redirects(after)),
  }
}

/** Compare finished publications, including the exact outputs the semantic model does not represent. */
export async function diffPublications(root: string, options: DiffSource) {
  const [before, after] = await readPair(root, options)
  const [oldReader, newReader] = await Promise.all([openBuild(before), openBuild(after)])
  return {
    baseline: receipt(before),
    current: receipt(after),
    artifacts: diffArtifacts(before.inventory, after.inventory),
    routes: routeChanges(oldReader.manifest, newReader.manifest),
    semantic: await semanticChanges(oldReader, newReader),
  }
}

export type PublicationDiffSection =
  | "artifacts"
  | "pages"
  | "redirects"
  | "documents"
  | "dependants"
  | "entities"
  | "relations"
  | "evidence"
  | "externalReferences"

async function diffRows(before: Build, after: Build, section: PublicationDiffSection) {
  if (section === "artifacts") {
    const changes = diffArtifacts(before.inventory, after.inventory)
    return {
      rows: (["added", "modified", "removed"] as const).flatMap((change) =>
        changes[change].map((path) => ({ path, change })),
      ),
    }
  }
  const [oldReader, newReader] = await Promise.all([openBuild(before), openBuild(after)])
  if (section === "pages" || section === "redirects")
    return { rows: routeChanges(oldReader.manifest, newReader.manifest)[section] }
  const { navigation, entities, ...semantic } = await semanticChanges(oldReader, newReader)
  const rows =
    section === "entities"
      ? Object.entries(entities).flatMap(([type, changes]) =>
          changes.map((change) => ({ type, ...change })),
        )
      : (semantic[section] ?? [])
  return { rows, navigation }
}

/** Page one kind of change from a verified pair. Cursors bind the position to both inventories and the section. */
export async function diffPublicationPage(
  root: string,
  options: DiffSource & {
    section: PublicationDiffSection
    limit?: number
    cursor?: string
  },
) {
  const { section, limit = 25, cursor } = options
  const [before, after] = await readPair(root, options)
  const scope = digest(canonicalJson([before.revision, after.revision, section]))
  const invalid = () =>
    new DocsError(
      "DOCS_DIFF_CURSOR",
      "Invalid or stale publication diff cursor. Restart the comparison.",
      { field: "input.cursor" },
    )
  let offset = 0
  if (cursor !== undefined) {
    const match = /^([0-9a-f]{64}):([1-9][0-9]{0,14})$/.exec(cursor)
    if (!match || match[1] !== scope) throw invalid()
    offset = Number(match[2])
  }
  const { rows, navigation } = await diffRows(before, after, section)
  if (offset && offset >= rows.length) throw invalid()
  const end = offset + limit
  return {
    baseline: receipt(before),
    current: receipt(after),
    section,
    total: rows.length,
    items: rows.slice(offset, end),
    ...(navigation !== undefined && { navigation }),
    ...(end < rows.length && { nextCursor: scope + ":" + end }),
  }
}
