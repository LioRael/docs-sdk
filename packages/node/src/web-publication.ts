import { mkdir, rename, rm, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { randomUUID } from "node:crypto"
import { canonicalJson, compileNavigationViews, createManifest, dimensionContext, searchRecords, indexSearchRecords, type Document, type SemanticIndex } from "@docs-sdk-dev/core"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import type { Manifest } from "@docs-sdk-dev/reader"
import { captureExpected, digest, loadProject, pageTitles, project } from "./project.js"
import { publishDimensions } from "./published-dimensions.js"
import { assetFiles, checkSite, publicationOptions, validateSemantics } from "./web.js"

export interface WebResourceAsset { sha256: string; base64: string }

export interface WebPublication {
  manifest: Manifest
  documents: Document[]
  search: ReturnType<typeof indexSearchRecords>
  semantic: SemanticIndex
  contexts?: Record<string, PublishedContext>
  resources?: Record<string, WebResourceAsset>
}

export async function compileWebPublication(root: string, expectedSnapshot?: string): Promise<WebPublication> {
  const snapshot = await captureExpected(root, expectedSnapshot)
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition, undefined, undefined, undefined, { renderPlan: true }).compile()
  const { index } = validateSemantics(documents, publicationOptions(definition))
  const resources = Object.fromEntries([...definition.providerAssets ?? []]
    .filter(([path]) => path.startsWith("resource-assets/"))
    .map(([path, bytes]) => [path, { sha256: digest(bytes), base64: Buffer.from(bytes).toString("base64") }]))
  const hasResources = Object.keys(resources).length > 0
  const redirects = checkSite(documents, definition.redirects, hasResources ? assetFiles(snapshot, definition.providerAssets) : undefined, definition)
  const search = indexSearchRecords(searchRecords(documents, definition.site?.searchCode))
  const buildRevision = digest(canonicalJson(["native-web-v1", snapshot.revision, documents, index, search,
    ...(hasResources ? [Object.entries(resources).map(([path, asset]) => [path, asset.sha256])] : [])]))
  const manifest = createManifest(documents, buildRevision)
  const dimensions = publishDimensions(manifest, definition)
  const contexts: Record<string, PublishedContext> = Object.create(null)
  for (const document of documents) {
    const axes = dimensions?.definitions(document.identity) ?? []
    const contract = dimensionContext(axes, definition.site?.context)
    const registered = new Set(contract?.keys.map(key => key.id))
    const preferences = { ...manifest.preferences }
    if (!registered.has("packageManager") && !preferences.packageManager && document.sections.some(section =>
      section.artifacts.some(artifact => artifact.html.includes("data-docs-package-install"))))
      preferences.packageManager = { default: "npm", values: ["npm", "pnpm", "yarn", "bun"] }
    const implicit = Object.entries(preferences).filter(([id]) => !registered.has(id))
    if (implicit.length) {
      const additions = implicit.map(([id, choice]) => ({ id, default: choice.default ?? choice.values[0]!, values: choice.values }))
      const names = additions.map(key => key.id)
      const tabs = contract?.grants.Tabs
      contexts[document.key] = { keys: [...contract?.keys ?? [], ...additions], grants: { ...contract?.grants,
        Tabs: { ...tabs, read: [...tabs?.read ?? [], ...names], write: [...tabs?.write ?? [], ...names] } } }
    } else if (contract) contexts[document.key] = contract
    const page = contexts[document.key]
    if (!page) continue
    const preferenceIDs = new Set(axes.filter(axis => axis.kind === "preference").map(axis => axis.name))
    contexts[document.key] = { ...page, keys: page.keys.map(key => preferenceIDs.has(key.id) ? { ...key, url: true } : key) }
  }
  if (redirects.length) manifest.redirects = redirects
  if (definition.site?.outline) manifest.outlineView = definition.site.outline
  const titles = { ...pageTitles(snapshot), ...definition.site?.navigation?.titles }
  if (Object.keys(titles).length) manifest.navigationTitles = titles
  if (definition.site?.navigation?.views || definition.registry?.ordered.some(extension => extension.navigation))
    manifest.navigationViews = compileNavigationViews(definition.site?.navigation?.views, documents, index, definition.registry?.ordered, titles)
  if (definition.providerReceipts?.length) manifest.providers = definition.providerReceipts
  return { manifest, documents, search, semantic: index, ...(Object.keys(contexts).length && { contexts }), ...(hasResources && { resources }) }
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
