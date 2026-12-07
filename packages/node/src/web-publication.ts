import { publishDimensionPlacements } from "./published-dimensions.js"
import { localeDimension } from "@docs-sdk-dev/reader"
import { mkdir, readFile, realpath, rename, rm, writeFile } from "node:fs/promises"
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path"
import { randomUUID } from "node:crypto"
import {
  canonicalJson,
  createManifest,
  createManifestBuilder,
  createProjectionCache,
  createSearchRecordBuilder,
  createSemanticIndexBuilder,
  isSourceAssetPath,
  hasPackageIslands,
  searchRecords,
  indexSearchRecords,
  DocsError,
  type CodeAnnotator,
  type ProjectionCache,
  type Document,
  type SemanticIndex,
} from "@docs-sdk-dev/core"
import type { Manifest } from "@docs-sdk-dev/reader"
import {
  captureExpected,
  createPageAssemblyCache,
  digest,
  loadProject,
  pageTitles,
  project,
} from "./project.js"
import {
  assetFiles,
  checkSite,
  publicationOptions,
  siteBasePath,
  siteSettings,
  validateSemantics,
} from "./web.js"
import { prepareMetadata, webMetadataResources } from "./metadata-publication.js"
import { annotateDocuments } from "./code-annotations.js"
import { attachExampleVerifications } from "./example-verifications.js"
import { openBuildCache, openProjectionCache } from "./projection-cache.js"
import {
  compileProjectNavigation,
  planPublicationAccess,
  populateAccessPresentation,
  publicationAssetBytes,
  publicPublicationAccess,
} from "./access-publication.js"
import type { ProjectDefinition } from "./load-config.js"
import type { Snapshot } from "./project.js"

import {
  createWebPublicationView,
  publicationContexts,
  type AccessPresentation,
  type PrivateWebPublication,
  type WebPublication,
} from "./web-publication-reader.js"
export {
  createWebPublicationView,
  openWebPublicationView,
  type WebResourceAsset,
  type WebPublication,
} from "./web-publication-reader.js"

export interface NativeWebPublication extends WebPublication {
  nativeInputs?: Record<string, string>
  protectedNativeModules?: readonly string[]
}

interface WebCompilationCache {
  projections: ProjectionCache
  assemblies: ReturnType<typeof createPageAssemblyCache>
  entities: ReturnType<typeof createSemanticIndexBuilder>
  manifest: ReturnType<typeof createManifestBuilder>
  search: typeof searchRecords
  save(): Promise<void>
}

interface WebPublicationCache {
  open(root: string): Promise<WebCompilationCache>
}

async function openCompilationStores(root: string) {
  const indexes = process.env.DOCS_SDK_INDEX_CACHE === "on"
  const isText = (value: unknown): value is string => typeof value === "string"
  const [projections, entities, search] = await Promise.all([
    process.env.DOCS_SDK_PROJECTION_CACHE === "on" ? openProjectionCache(root) : undefined,
    indexes ? openBuildCache(root, "semantic-entities", isText) : undefined,
    indexes ? openBuildCache(root, "search-text", isText) : undefined,
  ])
  return {
    projections: projections?.cache,
    entities: entities?.cache,
    search: search?.cache,
    async save() {
      await Promise.all([projections?.save(), entities?.save(), search?.save()])
    },
  }
}

export function createWebPublicationCache(): WebPublicationCache {
  let current: { root: string; cache: Promise<WebCompilationCache> } | undefined
  return {
    open(root) {
      const projectRoot = resolve(root)
      if (current?.root !== projectRoot) {
        current = {
          root: projectRoot,
          cache: openCompilationStores(projectRoot).then((stores) => ({
            projections: stores.projections ?? createProjectionCache(),
            assemblies: createPageAssemblyCache(),
            entities: createSemanticIndexBuilder(stores.entities),
            manifest: createManifestBuilder(),
            search: createSearchRecordBuilder(stores.search).records,
            save: stores.save,
          })),
        }
      }
      return current.cache
    },
  }
}

function nativeLocalInputs(snapshot: Snapshot) {
  return [...snapshot.files].filter(
    ([path, file]) => !file.git && !path.endsWith(".tsbuildinfo") && path !== "next-env.d.ts",
  )
}

function nativeInputRevisions(snapshot: Snapshot, documents: readonly Document[]) {
  if (documents.some((document) => document.nativeView || hasPackageIslands(document)))
    return Object.fromEntries(
      nativeLocalInputs(snapshot).map(([path, file]) => [path, file.revision]),
    )
}

function protectedPublication() {
  return new DocsError(
    "DOCS_ACCESS_DELIVERY",
    "This publication requires runtime access control. Configure a private server publication and authorize every request.",
  )
}

async function compilePublication(
  root: string,
  expectedSnapshot: string | undefined,
  isRuntime: boolean,
  hostCache?: WebPublicationCache,
  runtimeMetadata = false,
  annotateCode?: CodeAnnotator,
  onCompiled?: (input: {
    snapshot: Snapshot
    definition: ProjectDefinition
    documents: readonly Document[]
    index: SemanticIndex
    privateAssets?: readonly string[]
  }) => void,
) {
  const [snapshot, cache, stores] = await Promise.all([
    captureExpected(root, expectedSnapshot),
    hostCache?.open(root),
    hostCache ? undefined : openCompilationStores(root),
  ])
  const entities =
    cache?.entities ?? (stores?.entities && createSemanticIndexBuilder(stores.entities))
  const records =
    cache?.search ?? (stores?.search && createSearchRecordBuilder(stores.search).records)
  const sourceCache = cache?.assemblies.sources?.begin()
  const definition = await loadProject(root, snapshot, undefined, false, {
    sourceCache,
    generationExecutor: cache?.assemblies.generation,
  })
  const compiled = await project(
    snapshot,
    definition,
    undefined,
    cache?.projections ?? stores?.projections,
    cache?.assemblies,
    { renderPlan: true },
  ).compile()
  const annotated = annotateCode ? annotateDocuments(compiled, annotateCode) : compiled
  const plan = planPublicationAccess(definition, annotated, snapshot)
  if (plan && !isRuntime) throw protectedPublication()
  const { index } = validateSemantics(
    annotated,
    { ...publicationOptions(definition), snapshot },
    entities?.build,
  )
  onCompiled?.({
    snapshot,
    definition,
    documents: annotated,
    index,
    privateAssets: plan?.privateAssets,
  })
  async function commitCaches() {
    await (cache ?? stores)?.save()
    await sourceCache?.commit()
  }
  // Recorded example verification travels with the artifact that shows each example, for a theme's ExampleStatus.
  const documents = plan ? annotated : attachExampleVerifications(annotated, index)
  if (plan?.privateAssets.some((path) => snapshot.publicAssets.has("public" + path)))
    throw new DocsError(
      "DOCS_ACCESS_DELIVERY",
      "The host may serve public/ directly. Move protected files to protected-assets/ and update their URLs.",
    )
  const allAssets = plan && publicationAssetBytes(definition, snapshot)
  const files = allAssets
    ? [...allAssets.keys()].map((path) => "public" + path)
    : [...(definition.sourceAssets?.keys() ?? [])].some((path) =>
          path.startsWith("resource-assets/"),
        )
      ? assetFiles(snapshot, definition.sourceAssets)
      : undefined
  const redirects = checkSite(documents, definition.redirects, files, definition)
  const nativeInputs = nativeInputRevisions(snapshot, documents)
  const settings = siteSettings(definition.site, assetFiles(snapshot, definition.sourceAssets))
  const basePath = siteBasePath(settings.root)
  async function withMetadata(
    publication: NativeWebPublication,
    view?: ReturnType<typeof publicPublicationAccess>,
  ) {
    const value = await prepareMetadata({
      root,
      snapshot,
      definition,
      documents: publication.documents,
      site: { name: settings.title, root: settings.root, image: settings.image },
      access: plan && view ? { plan, view } : undefined,
      runtime: runtimeMetadata,
      includeReferencedPublicFiles: true,
    })
    publication.metadata = Object.fromEntries(
      Object.entries(value.pages).map(([key, page]) => [key, page.metadata]),
    )
    const robots = snapshot.publicAssets.get("public/robots.txt")
    if (robots && (!view || view.allowsAsset("/robots.txt"))) value.files.set("robots.txt", robots)
    publication.resources = { ...publication.resources, ...webMetadataResources(value.files) }
    if (value.deferred) publication.og = value.deferred
    if (basePath) publication.manifest.basePath = basePath
    publication.manifest.buildRevision = digest(
      canonicalJson([
        publication.manifest.buildRevision,
        publication.metadata,
        Object.entries(publication.resources).map(([path, resource]) => [path, resource.sha256]),
        publication.og,
      ]),
    )
    // Metadata author fields describe resource origins and are consumed during compilation.
    return {
      ...publication,
      documents: publication.documents.map(({ metadata, metadataSource, ...document }) => document),
    }
  }
  if (!plan) {
    const publication = await withMetadata(
      ordinaryWebPublication(documents, definition, snapshot, index, redirects, nativeInputs, {
        manifest: cache?.manifest,
        search: records,
      }),
    )
    await commitCaches()
    return { publication }
  }

  populateAccessPresentation(plan, definition, documents, index, snapshot)

  const resources = Object.fromEntries(
    [...allAssets!].map(([path, bytes]) => [
      path,
      { sha256: digest(bytes), base64: Buffer.from(bytes).toString("base64") },
    ]),
  )
  const presentation: AccessPresentation = {
    themeLabels: definition.site?.labels,
    persistenceId: definition.site?.persistenceId,
    searchCode: definition.site?.searchCode,
    outline: definition.site?.outline,
    outlineViews: definition.outlineViews,
    context: definition.site?.context,
    dimensions: definition.dimensions,
    ...(basePath && { basePath }),
  }
  const buildRevision = digest(
    canonicalJson([
      "native-web-access-v1",
      snapshot.revision,
      documents,
      plan,
      index,
      Object.entries(resources).map(([path, asset]) => [path, asset.sha256]),
      presentation,
    ]),
  )
  const view = publicPublicationAccess(plan, documents)
  const publication = createWebPublicationView(
    view,
    buildRevision,
    {
      ...presentation,
      ...(plan.siteRestricted && { themeLabels: undefined }),
      derivedDimensionSources: plan.derivedDimensionSources,
    },
    Object.fromEntries(
      Object.entries(resources)
        .filter(([path]) => path.startsWith("/resource-assets/") && view.allowsAsset(path))
        .map(([path, asset]) => [path.slice(1), asset]),
    ),
  )
  publication.accessRequired = true
  const server: PrivateWebPublication = {
    format: 1,
    buildRevision,
    access: plan,
    documents,
    resources,
    presentation,
    ...(nativeInputs && { nativeInputs }),
  }
  const published = await withMetadata(publication, view)
  server.buildRevision = published.manifest.buildRevision
  await commitCaches()
  return { publication: published, server }
}

/** Compile a public artifact. Request-time policy content requires an explicit private destination. */
export async function compileWebPublication(
  root: string,
  expectedSnapshot?: string,
  cache?: WebPublicationCache,
  onCompiled?: Parameters<typeof compilePublication>[6],
  privateOutput?: string,
): Promise<NativeWebPublication> {
  const { publication, server } = await compilePublication(
    root,
    expectedSnapshot,
    !!privateOutput,
    cache,
    false,
    undefined,
    onCompiled,
  )
  if (server && privateOutput) {
    const destination = await privatePublicationPath(root, privateOutput)
    await writeAtomically(destination, server)
  }
  return nativeBuildInput(publication, server)
}

function ordinaryWebPublication(
  documents: Document[],
  definition: ProjectDefinition,
  snapshot: Snapshot,
  index: SemanticIndex,
  redirects: NonNullable<Manifest["redirects"]>,
  nativeInputs: NativeWebPublication["nativeInputs"],
  builders: Partial<Pick<WebCompilationCache, "manifest" | "search">>,
): NativeWebPublication {
  const resources = Object.fromEntries(
    [...(definition.sourceAssets ?? [])]
      .filter(([path]) => path.startsWith("resource-assets/"))
      .map(([path, bytes]) => [
        path,
        { sha256: digest(bytes), base64: Buffer.from(bytes).toString("base64") },
      ]),
  )
  const hasResources = Object.keys(resources).length > 0
  const search = indexSearchRecords(
    (builders.search ?? searchRecords)(documents, definition.site?.searchCode),
    localeDimension(definition.editions),
  )
  const buildRevision = digest(
    canonicalJson([
      "native-web-v1",
      snapshot.revision,
      documents,
      index,
      search,
      definition.site?.labels,
      ...(hasResources
        ? [Object.entries(resources).map(([path, asset]) => [path, asset.sha256])]
        : []),
    ]),
  )
  const manifest = (builders.manifest ?? createManifest)(documents, buildRevision)
  if (definition.site?.persistenceId) manifest.persistenceId = definition.site.persistenceId
  if (redirects.length) manifest.redirects = redirects
  if (definition.site?.outline) manifest.outlineView = definition.site.outline
  if (definition.outlineViews) manifest.outlineViews = definition.outlineViews
  const titles = { ...pageTitles(snapshot), ...definition.site?.navigation?.titles }
  if (Object.keys(titles).length) manifest.navigationTitles = titles
  const views = compileProjectNavigation(definition, documents, index, snapshot, titles)
  if (views) manifest.navigationViews = views
  publishDimensionPlacements(manifest, definition.derivedDimensionSources)
  const contexts = publicationContexts(documents, manifest, definition, definition.site?.context)
  if (definition.publishedSources?.length) manifest.sources = definition.publishedSources
  if (definition.registry) manifest.extensions = definition.registry.descriptor
  return {
    manifest,
    documents,
    search,
    semantic: index,
    ...(definition.site?.labels && { themeLabels: definition.site.labels }),
    ...(Object.keys(contexts).length && { contexts }),
    ...(hasResources && { resources }),
    ...(nativeInputs && { nativeInputs }),
  }
}

function nativeBuildInput(
  publication: NativeWebPublication,
  server?: PrivateWebPublication,
): NativeWebPublication {
  if (!server) return publication
  const protectedNativeModules = server.access.protectedNativeModules
  return {
    ...publication,
    ...(server.nativeInputs && { nativeInputs: server.nativeInputs }),
    ...(protectedNativeModules?.length && { protectedNativeModules }),
  }
}

/** Host build inputs are validated before bundling. Access-policy receipts stay in the private build file. */
export async function readNativeWebPublication(
  root: string,
  output: string,
  privateOutput?: string,
): Promise<NativeWebPublication> {
  const publication: NativeWebPublication = JSON.parse(
    await readFile(resolve(root, output), "utf8"),
  )
  let server: PrivateWebPublication | undefined
  if (publication.accessRequired) {
    if (!privateOutput) throw protectedPublication()
    server = JSON.parse(
      await readFile(resolve(root, privateOutput), "utf8"),
    ) as PrivateWebPublication
    if (
      server.format !== 1 ||
      server.buildRevision !== publication.manifest.buildRevision ||
      !server.access
    )
      throw new DocsError(
        "DOCS_ACCESS_DELIVERY",
        "The private server publication does not match the public build revision.",
      )
  }
  const input = nativeBuildInput(publication, server)
  await verifyNativeWebInputs(root, input)
  return input
}

export async function verifyNativeWebInputs(root: string, publication: NativeWebPublication) {
  const modules = new Set([
    ...publication.documents.flatMap((document) =>
      document.nativeView ? [document.nativeView.module] : [],
    ),
    ...(publication.protectedNativeModules ?? []),
  ])
  if (!modules.size && !publication.nativeInputs) return
  const current = await captureExpected(root)
  const rootPath = await realpath(root)
  const stale = (source: string) =>
    new DocsError(
      "DOCS_NATIVE_VIEW_STALE",
      "A native page input differs from the prepared publication. Prepare the publication again.",
      { source },
    )
  const inputs = new Map(nativeLocalInputs(current))
  for (const [path, revision] of Object.entries(publication.nativeInputs ?? {}))
    if (inputs.get(path)?.revision !== revision) throw stale(path)
  for (const path of inputs.keys())
    if (!Object.hasOwn(publication.nativeInputs ?? {}, path)) throw stale(path)
  for (const path of modules)
    if (
      !isSourceAssetPath(path) ||
      !/\.(?:ts|tsx)$/.test(path) ||
      !Object.hasOwn(publication.nativeInputs ?? {}, path) ||
      (await realpath(resolve(rootPath, path)).catch(() => undefined)) !== resolve(rootPath, path)
    )
      throw stale(path)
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

async function privatePublicationPath(root: string, requested: string, publicFile?: string) {
  const rootPath = await realpath(root)
  const privateOutput = resolve(rootPath, requested)
  const folder = resolve(rootPath, ".docs-sdk")
  const directory = dirname(privateOutput)
  const inside = (path: string) => {
    const child = relative(folder, path)
    return child !== ".." && !child.startsWith(".." + sep) && !isAbsolute(child)
  }
  if (
    !inside(directory) ||
    (publicFile &&
      resolve(await realpath(dirname(publicFile)), basename(publicFile)) === privateOutput)
  )
    throw new DocsError(
      "DOCS_ACCESS_DELIVERY",
      "Set privateOutput to a distinct file within the project's .docs-sdk directory.",
    )
  // Check the existing ancestors before creating directories so a symlink cannot direct this write elsewhere.
  for (let ancestor = directory; inside(ancestor); ancestor = dirname(ancestor)) {
    const current = await realpath(ancestor).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error
      return undefined
    })
    if (current !== undefined && current !== ancestor)
      throw new DocsError(
        "DOCS_ACCESS_DELIVERY",
        "Private output cannot be written through a symlink.",
      )
    if (ancestor === folder) break
  }
  await mkdir(directory, { recursive: true, mode: 0o700 })
  return privateOutput
}

export async function writeWebPublication(
  root: string,
  output = ".docs-sdk/web-publication.json",
  expectedSnapshot?: string,
  options: {
    privateOutput?: string
    cache?: WebPublicationCache
    beforePublish?: (input: NativeWebPublication) => Promise<void>
    /** Annotates `twoslash` code blocks, such as `createTwoslashAnnotator()` from `@docs-sdk-dev/typescript/twoslash`. */
    annotateCode?: CodeAnnotator
  } = {},
) {
  const file = resolve(root, output)
  const { publication, server } = await compilePublication(
    root,
    expectedSnapshot,
    !!options.privateOutput,
    options.cache,
    true,
    options.annotateCode,
  )
  await mkdir(dirname(file), { recursive: true })
  const privateOutput = server
    ? await privatePublicationPath(root, options.privateOutput!, file)
    : undefined
  await options.beforePublish?.(nativeBuildInput(publication, server))
  if (server && privateOutput) await writeAtomically(privateOutput, server)
  await writeAtomically(file, publication)
  return {
    file,
    documents: publication.documents.length,
    buildRevision: publication.manifest.buildRevision,
  }
}
