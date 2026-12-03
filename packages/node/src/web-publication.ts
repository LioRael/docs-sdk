import { mkdir, realpath, rename, rm, writeFile } from "node:fs/promises"
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path"
import { randomUUID } from "node:crypto"
import { canonicalJson, compileNavigationViews, createManifest, searchRecords, indexSearchRecords, DocsError, type Document, type SemanticIndex } from "@docs-sdk-dev/core"
import type { Manifest } from "@docs-sdk-dev/reader"
import { captureExpected, digest, loadProject, pageTitles, project } from "./project.js"
import { assetFiles, checkSite, publicationOptions, validateSemantics } from "./web.js"
import { planPublicationAccess, populateAccessPresentation, publicationAssetBytes, publicPublicationAccess } from "./access-publication.js"
import type { ProjectDefinition } from "./load-config.js"
import type { Snapshot } from "./project.js"

import { createWebPublicationView, publicationContexts, type AccessPresentation, type PrivateWebPublication,
  type WebResourceAsset, type WebPublication } from "./web-publication-reader.js"
export { createWebPublicationView, openWebPublicationView, type WebResourceAsset, type WebPublication } from "./web-publication-reader.js"

function protectedPublication() {
  return new DocsError("DOCS_ACCESS_DELIVERY", "This publication requires runtime access control. Configure a private server publication and authorize every request.")
}

async function compilePublication(root: string, expectedSnapshot: string | undefined, isRuntime: boolean) {
  const snapshot = await captureExpected(root, expectedSnapshot)
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition, undefined, undefined, undefined, { renderPlan: true }).compile()
  const plan = planPublicationAccess(definition, documents, snapshot)
  if (plan && !isRuntime) throw protectedPublication()
  const { index } = validateSemantics(documents, publicationOptions(definition))
  if (plan?.privateAssets.some(path => snapshot.publicAssets.has("public" + path)))
    throw new DocsError("DOCS_ACCESS_DELIVERY", "The host may serve public/ directly. Move protected files to protected-assets/ and update their URLs.")
  const allAssets = plan && publicationAssetBytes(definition, snapshot)
  const files = allAssets ? [...allAssets.keys()].map(path => "public" + path)
    : [...definition.providerAssets?.keys() ?? []].some(path => path.startsWith("resource-assets/")) ? assetFiles(snapshot, definition.providerAssets) : undefined
  const redirects = checkSite(documents, definition.redirects, files, definition)
  if (!plan) return { publication: ordinaryWebPublication(documents, definition, snapshot, index, redirects) }

  populateAccessPresentation(plan, definition, documents, index, snapshot)

  const resources = Object.fromEntries([...allAssets!].map(([path, bytes]) =>
    [path, { sha256: digest(bytes), base64: Buffer.from(bytes).toString("base64") }]))
  const presentation: AccessPresentation = {
    searchCode: definition.site?.searchCode, outline: definition.site?.outline, context: definition.site?.context,
    preferences: definition.preferences, dimensions: definition.dimensions,
  }
  const buildRevision = digest(canonicalJson(["native-web-access-v1", snapshot.revision, documents, plan, index,
    Object.entries(resources).map(([path, asset]) => [path, asset.sha256]), presentation]))
  const view = publicPublicationAccess(plan, documents)
  const publication = createWebPublicationView(view, buildRevision, presentation, Object.fromEntries(Object.entries(resources)
    .filter(([path]) => path.startsWith("/resource-assets/") && view.allowsAsset(path)).map(([path, asset]) => [path.slice(1), asset])))
  publication.accessRequired = true
  const server: PrivateWebPublication = { format: 1, buildRevision, access: plan, documents, resources, presentation }
  return { publication, server }
}

/** Compile a public artifact. Request-time policy content requires an explicit private destination. */
export async function compileWebPublication(root: string, expectedSnapshot?: string): Promise<WebPublication> {
  return (await compilePublication(root, expectedSnapshot, false)).publication
}

function ordinaryWebPublication(documents: Document[], definition: ProjectDefinition, snapshot: Snapshot, index: SemanticIndex,
  redirects: NonNullable<Manifest["redirects"]>): WebPublication {
  const resources = Object.fromEntries([...definition.providerAssets ?? []]
    .filter(([path]) => path.startsWith("resource-assets/"))
    .map(([path, bytes]) => [path, { sha256: digest(bytes), base64: Buffer.from(bytes).toString("base64") }]))
  const hasResources = Object.keys(resources).length > 0
  const search = indexSearchRecords(searchRecords(documents, definition.site?.searchCode))
  const buildRevision = digest(canonicalJson(["native-web-v1", snapshot.revision, documents, index, search,
    ...(hasResources ? [Object.entries(resources).map(([path, asset]) => [path, asset.sha256])] : [])]))
  const manifest = createManifest(documents, buildRevision)
  const contexts = publicationContexts(documents, manifest, definition, definition.site?.context)
  if (redirects.length) manifest.redirects = redirects
  if (definition.site?.outline) manifest.outlineView = definition.site.outline
  const titles = { ...pageTitles(snapshot), ...definition.site?.navigation?.titles }
  if (Object.keys(titles).length) manifest.navigationTitles = titles
  if (definition.site?.navigation?.views || definition.registry?.ordered.some(extension => extension.navigation))
    manifest.navigationViews = compileNavigationViews(definition.site?.navigation?.views, documents, index, definition.registry?.ordered, titles)
  if (definition.providerReceipts?.length) manifest.providers = definition.providerReceipts
  return { manifest, documents, search, semantic: index, ...(Object.keys(contexts).length && { contexts }), ...(hasResources && { resources }) }
}

async function writeAtomically(file: string, value: WebPublication | PrivateWebPublication) {
  const staged = file + "." + randomUUID()
  try {
    await writeFile(staged, JSON.stringify(value), { flag: "wx", mode: 0o600 })
    await rename(staged, file)
  } finally {
    await rm(staged, { force: true })
  }
}

export async function writeWebPublication(root: string, output = ".docs-sdk/web-publication.json", expectedSnapshot?: string,
  options: { privateOutput?: string } = {}) {
  const file = resolve(root, output)
  const { publication, server } = await compilePublication(root, expectedSnapshot, !!options.privateOutput)
  await mkdir(dirname(file), { recursive: true })
  if (server) {
    const rootPath = await realpath(root)
    const privateOutput = resolve(rootPath, options.privateOutput!)
    const folder = resolve(rootPath, ".docs-sdk")
    const directory = dirname(privateOutput)
    const inside = (path: string) => {
      const child = relative(folder, path)
      return child !== ".." && !child.startsWith(".." + sep) && !isAbsolute(child)
    }
    if (!inside(directory) || resolve(await realpath(dirname(file)), basename(file)) === privateOutput)
      throw new DocsError("DOCS_ACCESS_DELIVERY", "Set privateOutput to a distinct file within the project's .docs-sdk directory.")
    // Check the existing ancestors before creating directories so a symlink cannot direct this write elsewhere.
    for (let ancestor = directory; inside(ancestor); ancestor = dirname(ancestor)) {
      const current = await realpath(ancestor).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error
        return undefined
      })
      if (current !== undefined && current !== ancestor)
        throw new DocsError("DOCS_ACCESS_DELIVERY", "Private output cannot be written through a symlink.")
      if (ancestor === folder) break
    }
    await mkdir(directory, { recursive: true, mode: 0o700 })
    await writeAtomically(privateOutput, server)
  }
  await writeAtomically(file, publication)
  return { file, documents: publication.documents.length, buildRevision: publication.manifest.buildRevision }
}
