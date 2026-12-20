import { resolveExampleAsset } from "@docs-sdk-dev/core/internal/reading"
import { scopedValues } from "./scoped-values.js"
import { documentViewPages, orderDocumentViews } from "./document-views.js"
import { planPublicationAccess, publicPublicationAccess } from "./access-publication.js"
import { dimensionData } from "./dimension-data.js"
import { metadataDataLayers } from "./metadata-inputs.js"
import {
  type ProjectDefinition,
  discoverConfig,
  loadConfig,
  type DiscoveredEntry,
  resolveOutlineSetting,
} from "./load-config.js"
import type { Redirect, Provenance, ReadSource } from "@docs-sdk-dev/core"
import {
  pageTitles,
  markPlainDirectory,
  isPlainDirectory,
  bodyRenderer,
  colocatedExamplePath,
  sectionCompanion,
  discoveredCodePages,
  discoveredProjectPages,
  prepareRouteSources,
  snapshotFiles,
  nativeViewProvenance,
  registerFolderNavigation,
} from "./project-discovery.js"
import {
  type DimensionDeclaration,
  validPersistenceId,
  createDimensionRegistry,
} from "@docs-sdk-dev/reader"
import { digest } from "./digest.js"
import {
  canonicalJson,
  editionPolicy,
  routeStyle,
  urlPolicy,
  DocsError,
  type Document,
  type EditionPolicy,
  defaultEditionRedirects,
  scopeRootRedirects,
  resolveRedirects,
  type GenerationExecutor,
  createGenerationExecutor,
  createExtractionSession,
  factPayload,
  createCompiler,
  createProjectionCache,
  type DiscoveredPage,
  applyFolderDefaults,
  type PageInput,
  bindDocumentProps,
  readPage,
  editionRoute,
  componentRegistry,
  semanticComponents,
  type ResolveDocumentInclude,
  type ResolveMdxFact,
  validateFrontmatter,
  validateConfig,
  type BrokenLink,
  brokenLinks,
  buildSemanticIndex,
  documentDimensions,
  documentEntityId,
  sectionMarkdown,
  documentMarkdown,
  type IncludedMarkdown,
  sectionEntityId,
  checkEditionRoutes,
  isSourceAssetPath,
} from "@docs-sdk-dev/core"
import { authoredAssets } from "./authored-assets.js"
import { capturedCodeSource } from "./captured-code-source.js"
import { type SourceAccess, sourceAccess } from "./source-access.js"
import { type Snapshot, toolchainState, snapshotDigest } from "./project-snapshot.js"
import { type SourceCacheTransaction } from "./source-cache.js"
import { loadThemeLabels } from "./theme-labels.js"
import { enableConfigModules, loaderFor, verifyModuleInputs } from "./project-loader.js"
import { realpath, readFile } from "node:fs/promises"
import type { NamespacedUnregister } from "tsx/esm/api"
import { loadRegistryTemplate } from "./template-registry.js"
import { pathToFileURL } from "node:url"
import { resolve, posix } from "node:path"
import { declarationHost } from "./declaration-host.js"
import { isConventionExample } from "@docs-sdk-dev/core/sources"
import { resolveExampleSources } from "./example-sources.js"
import { discoverProjectResources } from "@docs-sdk-dev/core/resources"
import { inspectPageModules } from "./page-modules.js"
import {
  type DefinedExample,
  variantId,
  groupExamples,
  markdownDependencies,
  contextualMarkdown,
  hasValueToken,
} from "@docs-sdk-dev/core"
import type { createPageAssemblyCache } from "./page-assembly-cache.js"
import { AsyncLocalStorage } from "node:async_hooks"
import { validateNativePresentation } from "./source-views.js"
import { packageIncludes } from "./package-includes.js"
import {
  conditionReferences,
  type Condition,
  createSemanticReader,
  documentKey,
  resolveContext,
  selectContextProjection,
  type Context,
} from "@docs-sdk-dev/reader"
import { validateAccessRules } from "@docs-sdk-dev/core/access"
import { entryOverlays, generatedCompiler } from "./entry-overlays.js"
import { record, type Arguments, type DocumentInputs } from "@docs-sdk-dev/reader/content-schema"
import { selectFactValue } from "@docs-sdk-dev/reader/composition"
export { pagesDirectory, snapshotFiles, navigationFiles, pageTitles } from "./project-discovery.js"

export { digest } from "./digest.js"

export {
  capture,
  captureExpected,
  editSnapshotInputs,
  materializeSnapshot,
  projectPath,
  replaceSnapshotInput,
  snapshotSourceMap,
  toolchainState,
  type Snapshot,
} from "./project-snapshot.js"
export { createPageAssemblyCache } from "./page-assembly-cache.js"
/** Site-wide configuration evaluated by the project, including the visible folder labels and effective redirects. */
export function presentationRevision(
  site: ProjectDefinition["site"],
  redirects: readonly Redirect[],
  dimensions: ProjectDefinition["dimensions"],
  editions: ProjectDefinition["editions"],
  folderTitles: ReturnType<typeof pageTitles>,
  urls?: ProjectDefinition["urls"],
  dimensionDeclarations?: readonly DimensionDeclaration[],
) {
  return digest(
    canonicalJson({
      site,
      redirects,
      dimensions,
      editions,
      folderTitles,
      ...(dimensionDeclarations?.length && { dimensionDeclarations }),
      ...(urls !== undefined && { urls }),
    }),
  )
}

/** Site directories the build writes; a values-style edition URL may not start with one. */
export const generatedDirectories = ["assets/", "content/", "semantic/", "search/"]

/** The route style of a project, from its `dimensions`, `urls` and `editions` settings. */
export function projectRouteStyle(
  definition: Pick<ProjectDefinition, "dimensions" | "urls" | "editions">,
  source?: string,
) {
  const policy = editionPolicy(definition.editions)
  return routeStyle(
    projectDimensions(definition.dimensions, source),
    urlPolicy(definition.urls, policy, source),
    policy,
  )
}

/** Check the `dimensions` export: distinct lowercase names. */
export function projectDimensions(dimensions: unknown, source?: string) {
  if (dimensions === undefined) return undefined
  if (
    !Array.isArray(dimensions) ||
    dimensions.some(
      (name) => typeof name !== "string" || !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(name),
    ) ||
    new Set(dimensions).size !== dimensions.length
  )
    throw new DocsError(
      "DOCS_PROJECT_INVALID",
      'dimensions lists distinct dimension names, such as ["version", "locale"].',
      { source, field: "dimensions" },
    )
  return dimensions as string[]
}
/** All routes the publisher redirects, including generated edition aliases and scope roots. */
export function projectRedirects(
  documents: readonly Document[],
  declared: readonly Redirect[] = [],
  editions?: EditionPolicy,
  dimensions?: readonly string[],
  urls?: unknown,
) {
  const directory = (path: string) => (path.endsWith("/") ? path : path + "/")
  const policy = editionPolicy(editions)
  const urlSettings = urlPolicy(urls, policy)
  const style = routeStyle(projectDimensions(dimensions), urlSettings, policy)
  const routes = new Set(documents.map(({ route }) => route))
  const redirectOptions = { pairs: urlSettings.redirectPairs }
  const legacy = documents
    .filter(({ legacyIndex }) => legacyIndex)
    .map(({ identity, route }) => ({
      identity,
      from: editionRoute(identity, identity.id, style),
      to: route,
    }))
  const destinations = new Map(legacy.map(({ from, to }) => [from, to]))
  const former = [
    ...legacy,
    ...defaultEditionRedirects(
      legacy.map(({ identity, from }) => ({ identity, route: from })),
      policy,
      style,
      routes,
      redirectOptions,
    ).map(({ from, to }) => ({ from, to: destinations.get(to)! })),
  ]
  const formerRoutes = new Map(
    former.filter(({ from }) => !routes.has(from)).map(({ from, to }) => [from, to]),
  )
  const redirects = declared.flatMap((redirect) => {
    if (typeof redirect?.from !== "string" || typeof redirect.to !== "string") return [redirect]
    const path = redirect.to.split(/[?#]/, 1)[0]!
    const target = formerRoutes.get(directory(path))
    if (!target) return [redirect]
    if (directory(redirect.from) === target && path.length === redirect.to.length) return []
    return [{ from: redirect.from, to: target + redirect.to.slice(path.length) }]
  })
  const from = redirects.map((redirect) =>
    typeof redirect?.from === "string" ? directory(redirect.from) : redirect?.from,
  )
  const aliases = defaultEditionRedirects(documents, policy, style, from, redirectOptions)
  const taken = new Set([...routes, ...from, ...aliases.map(({ from }) => from)])
  const legacyAliases: Redirect[] = []
  for (const { from, to } of former) {
    if (taken.has(from)) continue
    taken.add(from)
    legacyAliases.push({ from, to })
  }
  const roots = scopeRootRedirects(documents, policy, taken, style)
  return resolveRedirects([...redirects, ...aliases, ...legacyAliases, ...roots], routes)
}

const collectionHost = new WeakMap<
  ProjectDefinition,
  {
    root: string
    revision: string | undefined
    generationExecutor: GenerationExecutor
    authority: string | undefined
    collectionRevision(orderFiles: ReadonlySet<string>): string | undefined
    verifyResult<T>(run: () => T | Promise<T>): Promise<T>
  }
>()

export interface SourceHostOptions {
  includeDrafts?: boolean
  sourceAccess?: SourceAccess
  signal?: AbortSignal
}

type ProjectLoadOptions = SourceHostOptions & {
  declarationsOnly?: boolean
  inspectSources?: boolean
  moduleDirectory?: string
  sourceCache?: SourceCacheTransaction
  generationExecutor?: GenerationExecutor
}

export async function loadProject(
  root: string,
  snapshot: Snapshot,
  candidate?: { file: string; text: string },
  includeModule = false,
  options: ProjectLoadOptions = {},
): Promise<ProjectDefinition> {
  const normalized = await normalizeProject(root, snapshot, candidate, includeModule, options)
  return options.declarationsOnly ? normalized.declarations : normalized.prepareSources()
}

/** Load and validate trusted project declarations against one capture before running Sources. */
export async function normalizeProject(
  root: string,
  snapshot: Snapshot,
  candidate?: { file: string; text: string },
  includeModule = false,
  {
    inspectSources = false,
    includeDrafts,
    sourceCache,
    generationExecutor = createGenerationExecutor(),
    sourceAccess: authorized,
    signal,
    moduleDirectory = root,
  }: Omit<ProjectLoadOptions, "declarationsOnly"> = {},
): Promise<{
  declarations: ProjectDefinition
  prepareSources(): Promise<ProjectDefinition>
}> {
  const { entry, extensions } = discoverConfig(snapshot.files)
  const moduleFile =
    includeModule && snapshot.files.has("content/documentation.module.ts")
      ? "content/documentation.module.ts"
      : undefined
  const examplesDirectory = "content/examples/"
  const colocatedExample = colocatedExamplePath()
  const hasExamples = [...snapshot.files].some(
    ([file, value]) =>
      !value.git &&
      (colocatedExample(file) !== undefined ||
        (file.startsWith(examplesDirectory) &&
          isConventionExample(file.slice(examplesDirectory.length)))),
  )
  const hasResources =
    !entry &&
    !extensions.length &&
    !moduleFile &&
    !hasExamples &&
    discoverProjectResources(
      [...snapshot.files].flatMap(([file, value]) => (value.git ? [] : [file])),
    ).length > 0
  if (!entry && !extensions.length && !moduleFile && !hasExamples && !hasResources) {
    const definition = loadThemeLabels(snapshot.files, { collections: () => ({}) })
    markPlainDirectory(definition, snapshot)
    await discoveredCodePages(snapshot, definition, moduleDirectory)
    registerFolderNavigation(snapshot, definition)
    return { declarations: definition, prepareSources: async () => definition }
  }
  if (JSON.parse(snapshot.files.get("package.json")?.text ?? "{}").type !== "module")
    enableConfigModules()
  const moduleRoot = await realpath(moduleDirectory)
  const currentScope = await loaderFor(moduleRoot, snapshot, "docs-config-")
  function verifyResult<T>(run: (loader: NamespacedUnregister) => T | Promise<T>): Promise<T> {
    return currentScope.use(run, () => verifyModuleInputs(currentScope, moduleRoot, snapshot))
  }
  let definition = await verifyResult<ProjectDefinition>(async (loader) => {
    const importFile = async (path: string): Promise<{ default: unknown }> =>
      /(?:^|[/.])(?:value|navigation)\.json$/.test(path)
        ? { default: JSON.parse(snapshot.files.get(path)!.text) as unknown }
        : path.endsWith(".template.json") || path.endsWith("/template.json")
          ? { default: await loadRegistryTemplate(root, snapshot.files.get(path)!.text, path) }
          : ((await loader.import(
              pathToFileURL(resolve(moduleRoot, path)).href,
              import.meta.url + "?docs-config-entry",
            )) as { default: unknown })
    // loadConfig checks the exported declaration before reading it.
    const exported = (entry ? (await importFile(entry)).default : {}) as Parameters<
      typeof loadConfig
    >[0]
    const definition = await loadConfig(
      exported,
      entry,
      extensions,
      importFile,
      snapshot.environment?.values ?? {},
      declarationHost(root),
      (options) =>
        discoverProjectResources(
          [...snapshot.files].flatMap(([file, value]) => (value.git ? [] : [file])),
          options,
        ),
      async () =>
        (
          JSON.parse(
            await readFile(
              new URL("../package.json", import.meta.resolve("@docs-sdk-dev/core")),
              "utf8",
            ),
          ) as { version: string }
        ).version,
    )
    if (definition.metadataLayers?.length)
      definition.metadataLayers = metadataDataLayers(snapshot, definition.metadataLayers)
    if (!definition.site?.persistenceId) {
      const { name } = JSON.parse(snapshot.files.get("package.json")?.text ?? "{}") as {
        name?: unknown
      }
      if (validPersistenceId(name)) definition.site = { ...definition.site, persistenceId: name }
    }
    // The trusted project module file default-exports its `defineModule` declaration.
    if (moduleFile && !definition.module)
      definition.module = (await importFile(moduleFile)).default as ProjectDefinition["module"]
    if (definition.ogTemplates?.length || definition.ogRenderers?.length) {
      const resources = [...(definition.ogTemplates ?? []), ...(definition.ogRenderers ?? [])]
      const receipts = new Map<string, readonly Provenance[]>()
      await inspectPageModules(snapshot.files, [], true, {
        root: moduleRoot,
        modules: resources.flatMap(({ source }) => (source ? [source] : [])),
        receipts,
      })
      const { toolchain } = toolchainState(snapshot.files)
      for (const resource of resources) {
        const inputs = resource.source ? receipts.get(resource.source) : undefined
        resource.revision = digest(
          canonicalJson([
            resource.id,
            resource.revision ?? null,
            inputs ?? [],
            toolchain ?? null,
            snapshot.environment?.revision ?? null,
          ]),
        )
      }
    }
    return definition
  })
  definition = loadThemeLabels(snapshot.files, definition, entry)
  let prepared: Promise<ProjectDefinition> | undefined
  return {
    declarations: definition,
    prepareSources: () => (prepared ??= prepare()),
  }

  async function prepare(): Promise<ProjectDefinition> {
    // Include importable local files even before a provider's first lazy import in this namespace.
    // Project code can declare other inputs through the provider read contract.
    const imported = currentScope.imports
    const importable = [...snapshot.files].filter(
      ([path]) =>
        imported.has(path) ||
        /\.(?:[cm]?[jt]sx?|json|wasm)$|(?:^|\/)(?:bun\.lockb?|pnpm-lock\.yaml|yarn\.lock)$/.test(
          path,
        ),
    )
    function hostKey(excluded?: ReadonlySet<string>) {
      if (![...imported].every((path) => snapshot.files.has(path))) return
      return digest(
        JSON.stringify([
          moduleRoot,
          ...(snapshot.environment ? [snapshot.environment.revision] : []),
          ...importable
            .filter(([path]) => !excluded?.has(path) || imported.has(path))
            .map(([path, file]) => [path, file.revision]),
        ]),
      )
    }
    const hostRevision = hostKey()
    const revisions = new WeakMap<ReadonlySet<string>, { imports: string; revision?: string }>()
    function collectionRevision(orderFiles: ReadonlySet<string>) {
      if (!orderFiles.size) return hostRevision
      const imports = JSON.stringify([...currentScope.imports].sort())
      const previous = revisions.get(orderFiles)
      if (previous?.imports === imports) return previous.revision
      const revision = hostKey(orderFiles)
      revisions.set(orderFiles, { imports, revision })
      return revision
    }
    const host = {
      root,
      revision: hostRevision,
      collectionRevision,
      verifyResult,
      generationExecutor,
      authority: undefined as string | undefined,
    }
    const readCapturedInput: ReadSource = async (path) => {
      if (candidate?.file === path)
        return {
          text: candidate.text,
          bytes: () => Buffer.from(candidate.text),
          revision: digest(candidate.text),
        }
      const input = snapshot.files.get(path)
      if (!input)
        throw new DocsError(
          "DOCS_SOURCE_MISSING",
          "Source input was absent in the project snapshot.",
          { source: path },
        )
      return input
    }
    const spec = snapshot.files.get("docs.sources.json")?.text
    const access = sourceAccess(spec ? JSON.parse(spec) : undefined, authorized)
    host.authority = access.revision
    const signals = [signal, access.timeoutMs && AbortSignal.timeout(access.timeoutMs)].filter(
      (s): s is AbortSignal => !!s,
    )
    const extraction = createExtractionSession(readCapturedInput, {
      ...access,
      signal: signals.length ? AbortSignal.any(signals) : undefined,
    })
    const allowedFiles = Object.freeze([...snapshot.files.keys()].filter(access.allowsPath).sort())
    extraction.check()
    function snapshotRevisionWith(path: string, previousRevision?: string) {
      const inputs = [...snapshot.files].flatMap(([file, input]) =>
        file !== path
          ? [[file, input.revision]]
          : previousRevision
            ? [[file, previousRevision]]
            : [],
      )
      return snapshotDigest(inputs, snapshot.environment?.revision)
    }
    collectionHost.set(definition, host)
    await discoveredCodePages(snapshot, definition, moduleDirectory)
    if (definition.modules?.length)
      definition.federation = await (
        await import("./federation.js")
      ).discoverFederation(root, snapshot, definition.modules)
    if (!definition.prepareSources) {
      registerFolderNavigation(snapshot, definition)
      return definition
    }
    const prepared = await verifyResult((loader) =>
      definition.prepareSources?.(
        extraction.read,
        allowedFiles,
        inspectSources,
        sourceCache && hostRevision
          ? { cache: sourceCache, hostRevision, declarationScope: moduleRoot }
          : undefined,
        extraction,
        async (path) => {
          const input = snapshot.files.get(path)
          if (!input || input.git || !/\.[cm]?[jt]s$/.test(path))
            throw new DocsError(
              "DOCS_DISCOVERY_METADATA",
              "Expected a locally owned project metadata module.",
              { source: path },
            )
          return (
            (await loader.import(
              pathToFileURL(resolve(root, path)).href,
              import.meta.url + "?docs-config-entry",
            )) as { default: unknown }
          ).default
        },
        snapshotRevisionWith,
        { executor: generationExecutor, authority: access.revision, revision: hostRevision },
        (read) => prepareRouteSources(snapshot, read),
        includeDrafts,
      ),
    )
    const assets = prepared?.assets
    const assetAccess = prepared?.assetAccess
    const resourceExamples: DefinedExample[] = []
    for (const entity of prepared?.entities ?? []) {
      const bundle = (
        entity.data as { bundle?: import("@docs-sdk-dev/core/resources").ResourceBundle } | null
      )?.bundle
      if (entity.type !== "example" || !bundle?.preview) continue
      const exact = variantId(entity.id, entity.context)
      const outputRevision = digest(
        factPayload(entity.type, entity.data, entity.schemaVersion, entity.priority),
      )
      const files = [
        bundle.entry,
        bundle.preview.source,
        ...(bundle.css ?? []),
        ...(bundle.imports ?? []),
      ]
      const owners = (prepared?.published ?? []).filter(
        (receipt) =>
          receipt.facts?.some(
            (fact) => fact.variant === exact && fact.revision === outputRevision,
          ) && files.every((path) => receipt.assets?.some((asset) => asset.path === path)),
      )
      if (owners.length !== 1)
        throw new DocsError(
          "DOCS_EXAMPLE_INVALID",
          "An example preview and its bundle must have the same Source owner.",
          { source: bundle.entry },
        )
      const id = entity.id.slice("example:".length)
      const markdown = bundle.preview.markdown
      const css = bundle.css ?? []
      const imports = bundle.imports && [...new Set([bundle.entry, ...bundle.imports])]
      const preloadFiles = imports && [
        ...imports.map((path) => ({
          path,
          kind: "module" as const,
          bytes: assets!.get(path)!.byteLength,
        })),
        ...[...new Set(css)].map((path) => ({
          path,
          kind: "style" as const,
          bytes: assets!.get(path)!.byteLength,
        })),
      ]
      const revision =
        preloadFiles &&
        digest(JSON.stringify(preloadFiles.map(({ path }) => [path, digest(assets!.get(path)!)])))
      const resource = {
        id: entity.id,
        entry: bundle.entry,
        source: bundle.preview.source,
        css,
        export: bundle.preview.export ?? "mount",
        ...(preloadFiles && { files: preloadFiles, revision }),
      }
      const asset = {
        markdown,
        example: {
          id,
          source: bundle.sourceFile ?? entity.provenance[0]?.source ?? resource.source,
          context: entity.context ?? {},
          resource,
          ...(bundle.preview.preload && { preload: bundle.preview.preload }),
        },
      }
      resourceExamples.push(groupExamples(id, markdown, [asset]))
    }
    const publicFacts = new Set(
      Object.values(definition.module?.exports ?? {}).flatMap((ref) =>
        "entity" in ref ? [ref.entity] : [],
      ),
    )
    const discovered = (prepared?.examples ?? []).map((asset) =>
      groupExamples(asset.example.id, asset, [asset]),
    )
    const examples = [...(definition.examples ?? []), ...resourceExamples, ...discovered]
    const resolved = {
      ...definition,
      ...(examples.length && {
        examples: await resolveExampleSources(examples, snapshot.files),
      }),
      entities: [
        ...(definition.entities ?? []),
        ...(prepared?.entities ?? []),
        ...(prepared?.privateFacts.filter((fact) => publicFacts.has(fact.id)) ?? []),
      ],
      relations: [...(definition.relations ?? []), ...(prepared?.relations ?? [])],
      ...(assets?.size && { sourceAssets: assets }),
      ...(prepared?.navigationViews && {
        site: {
          ...definition.site,
          navigation: {
            ...definition.site?.navigation,
            views: { ...definition.site?.navigation?.views, ...prepared.navigationViews },
          },
        },
      }),
      ...(prepared && {
        publishedSources: prepared.published,
        pages: [...(definition.pages ?? []), ...prepared.pages],
        privateFacts: prepared.privateFacts,
      }),
      ...(assetAccess?.size && { inheritedAssetAccess: assetAccess }),
    }
    collectionHost.set(resolved, host)
    registerFolderNavigation(snapshot, resolved)
    return resolved
  }
}

/** Run producer callbacks under the same tracked module scope that loaded the declaration. */
export function withProjectCode<T>(
  definition: ProjectDefinition,
  run: () => Promise<T>,
): Promise<T> {
  const host = collectionHost.get(definition)
  return host ? host.verifyResult(run) : run()
}

export function project(
  snapshot: Snapshot,
  definition: ProjectDefinition,
  candidate?: { file: string; text: string },
  fragments?: Parameters<typeof createCompiler>[1],
  assemblies?: ReturnType<typeof createPageAssemblyCache>,
  options?: {
    renderPlan?: boolean
    includeDrafts?: boolean
    editorSource?: boolean
    parsePlainMarkdown?: NonNullable<Parameters<typeof createCompiler>[3]>["parsePlainMarkdown"]
  },
) {
  // Every page compiler in this project shares route-independent Markdown, such as grouped example fallbacks.
  fragments ??= createProjectionCache()
  const includeDrafts = options?.includeDrafts === true
  const editorSource = options?.editorSource === true
  const draftFiles = new Set<string>()
  const restrictions = new AsyncLocalStorage<ReadonlySet<string>>()
  // An unsaved page an editor compiles with `draft` replaces the file for that compilation only.
  const drafts = new AsyncLocalStorage<{ file: string; text: string }>()
  const read: ReadSource = async (source) => {
    const allowed = restrictions.getStore()
    if (allowed && !allowed.has(source))
      throw new DocsError("DOCS_SOURCE_MISSING", "Declare this collection input before using it.", {
        source,
      })
    const draft = drafts.getStore()
    if (draft?.file === source) return { text: draft.text, revision: digest(draft.text) }
    if (draftFiles.has(source))
      throw new DocsError(
        "DOCS_CONTENT_REFERENCE",
        "A published document cannot include a draft file.",
        {
          source,
        },
      )
    if (candidate?.file === source)
      return { text: candidate.text, revision: digest(candidate.text) }
    const file = snapshot.files.get(source) ?? definition.federation?.inputs.get(source)
    if (!file)
      throw new DocsError("DOCS_SOURCE_MISSING", "Source was absent in the project snapshot.", {
        source,
      })
    return file
  }
  const registry = definition.collections()
  const dataFiles = dimensionData(snapshot)
  const policy = editionPolicy(definition.editions)
  const pageInput = (page: DiscoveredPage) => {
    const git = snapshot.files.get(page.file)?.git
    return git ? { ...page, git } : page
  }
  const declaredPages = [...(definition.pages ?? []), ...(definition.federation?.pages ?? [])]
  const discovery = discoveredProjectPages(
    snapshot,
    candidate,
    isPlainDirectory(definition),
    definition.pageDiscovery,
    { explicitFiles: new Set(declaredPages.map(({ file }) => file)) },
  )
  const scopedTemplates = new Map<
    string,
    NonNullable<ProjectDefinition["templateLayers"]>[number]
  >()
  for (const layer of definition.templateLayers ?? []) {
    const owner = layer.directory
      ? posix.dirname(layer.file)
      : layer.file.replace(/\.template\.[^.]+$/, "")
    const key = (layer.directory ? "directory:" : "file:") + owner
    const previous = scopedTemplates.get(key)
    if (previous)
      throw new DocsError(
        "DOCS_RESOURCE_CONFLICT",
        "Template scope already declared by " + previous.file,
        {
          source: layer.file,
        },
      )
    scopedTemplates.set(key, layer)
  }
  function applyTemplateConvention(page: PageInput): PageInput {
    if (
      page.meta?.template !== undefined ||
      page.defaultOrigins?.some(({ field }) => field === "template")
    )
      return page
    let match = scopedTemplates.get("file:" + page.file.replace(/(?:\.doc)?\.[^.]+$/, ""))
    let directory = posix.dirname(page.file)
    while (!match && directory !== ".") {
      match = scopedTemplates.get("directory:" + directory)
      directory = posix.dirname(directory)
    }
    return match
      ? {
          ...page,
          meta: { data: {}, ...page.meta, template: match.id },
          defaultOrigins: [
            ...(page.defaultOrigins ?? []),
            { field: "template", source: match.file, action: "set" },
          ],
        }
      : page
  }
  const directoryNavigation = new Map<
    string,
    NonNullable<ProjectDefinition["navigationLayers"]>[number]
  >()
  const companionNavigation = new Map<
    string,
    NonNullable<ProjectDefinition["navigationLayers"]>[number]
  >()
  for (const layer of definition.navigationLayers ?? []) {
    if (layer.directory) directoryNavigation.set(posix.dirname(layer.file), layer)
    else companionNavigation.set(layer.file.replace(/\.navigation\.[^.]+$/, ""), layer)
  }
  function applyNavigationConvention(page: PageInput): PageInput {
    const presentation = page.meta?.presentation
    if (
      presentation === null ||
      (presentation !== undefined &&
        (typeof presentation !== "object" || Object.hasOwn(presentation, "sidebar"))) ||
      page.defaultOrigins?.findLast(({ field }) => field === "presentation")?.action === "clear"
    )
      return page
    const folder = discovery.navigationFor(page)
    let layer = companionNavigation.get(page.file.replace(/(?:\.doc)?\.[^.]+$/, ""))
    let directory = posix.dirname(page.file)
    while (!layer) {
      if (folder && posix.dirname(folder.source) === directory) break
      layer = directoryNavigation.get(directory)
      if (directory === ".") break
      directory = posix.dirname(directory)
    }
    layer ??= folder && { id: folder.id, file: folder.source, directory: true }
    return layer
      ? {
          ...page,
          meta: { ...page.meta, presentation: { ...presentation, sidebar: layer.id } },
          defaultOrigins: [
            ...(page.defaultOrigins ?? []),
            { field: "presentation", source: layer.file, action: "set" },
          ],
        }
      : page
  }
  function applyBodyRenderer(page: PageInput): PageInput {
    if (page.nativeView) return page
    const nativeView = bodyRenderer(snapshot, page.file)
    return nativeView ? { ...page, nativeView } : page
  }
  const authoredSections = new Map<string, Map<string, string>>()
  for (const [file, input] of snapshot.files) {
    if (input.git) continue
    const companion = sectionCompanion(file)
    if (!companion) continue
    const { owner, section } = companion
    const files = authoredSections.get(owner) ?? new Map()
    if (files.has(section))
      throw new DocsError(
        "DOCS_RESOURCE_CONFLICT",
        "Choose one file for section " + section + ".",
        {
          source: file,
        },
      )
    files.set(section, file)
    authoredSections.set(owner, files)
  }
  const authoredPages = [
    ...discovery.pages.map((page) => applyTemplateConvention(pageInput(page))),
    ...declaredPages.map((page) =>
      applyTemplateConvention(
        applyFolderDefaults(page, discovery.defaultsFor(page.scope, page.file), page.file, true),
      ),
    ),
  ]
    .map(applyNavigationConvention)
    .map(applyBodyRenderer)
  const requiredScopeRevision = digest(
    canonicalJson(
      snapshotFiles(snapshot)
        .filter(({ path }) => /(?:^|\/)(?:_?meta\.json|_meta\.ts)$/.test(path))
        .map(({ source, text }) => [source, text]),
    ),
  )
  for (const page of authoredPages)
    if (page.draft !== undefined && typeof page.draft !== "boolean")
      throw new DocsError("DOCS_PAGE_INVALID", "draft must be a boolean.", {
        source: page.file,
        field: "draft",
      })
  const draftPages = includeDrafts ? [] : authoredPages.filter((page) => page.draft)
  const visiblePages = draftPages.length
    ? authoredPages.filter((page) => !page.draft)
    : authoredPages
  const visibleFiles = new Set(visiblePages.map(({ file }) => file))
  for (const { file } of draftPages)
    if (!visibleFiles.has(file) && /\.(?:mdx?|doc\.json)$/.test(file)) draftFiles.add(file)
  const draftRefs = new Set(draftPages.map(({ scope, id }) => scope + "/" + id))
  const pages = visiblePages.some((page) => page.nativeView)
    ? validateNativePresentation(visiblePages, snapshot.files, nativeViewProvenance(snapshot))
    : visiblePages
  const dimensions = projectDimensions(definition.dimensions, discoverConfig(snapshot.files).entry)
  const style = projectRouteStyle(definition, discoverConfig(snapshot.files).entry)
  const axes = editionPolicy(definition.editions)?.axes
  for (const page of pages)
    for (const name of Object.keys(page.routeDimensions ?? {})) {
      const axis = axes?.[name]
      if (!axis || axis.kind === "preference")
        throw new DocsError(
          "DOCS_ROUTE_PARAMETERS",
          "Route parameters can bind declared edition dimensions only.",
          {
            source: page.file,
            field: name,
          },
        )
    }
  const routeOfPage = (page: PageInput) =>
    editionRoute(
      { scope: page.scope, id: page.id, dimensions: page.dimensions ?? {} },
      page.slug ?? page.id,
      style,
      page.placementRoute,
      page.routeDimensions,
    )
  const authorRoutes = new Map(
    pages.filter((page) => !page.routeParameters).map((page) => [page.file, routeOfPage(page)]),
  )
  const dynamicRoutes = new Map<string, PageInput[]>()
  for (const page of pages) {
    if (!page.routeParameters) continue
    const candidates = dynamicRoutes.get(page.file) ?? []
    candidates.push(page)
    dynamicRoutes.set(page.file, candidates)
  }
  function routeMatches(current: PageInput["routeParameters"], target: PageInput) {
    return (
      !target.routeParameters ||
      Object.entries(target.routeParameters).every(
        ([key, value]) => current && Object.hasOwn(current, key) && current[key] === value,
      )
    )
  }
  const localAssets = authoredAssets(snapshot)
  const providedAssets = definition.sourceAssets
  const mountedAssets = new Map<string, string>()
  for (const path of snapshot.publicAssets.keys()) {
    const git = snapshot.files.get(path)?.git
    if (git)
      mountedAssets.set(
        `${git.source}:${git.path}`,
        path.slice("public".length).split("/").map(encodeURIComponent).join("/"),
      )
  }
  const origins = [...snapshot.files].flatMap(([path, file]) =>
    file.git ? [[path, file.git.source, file.git.path]] : [],
  )
  const renderPlan =
    !!options?.renderPlan ||
    !!definition.site?.theme?.module ||
    snapshot.files.has("site/theme.tsx") ||
    (definition.siteThemes?.length ?? 0) > 0 ||
    snapshot.files.has("site/renderers.tsx")
  const linkRevision = digest(
    JSON.stringify([
      includeDrafts &&
        (Object.keys(registry).length > 0 || authoredPages.some((page) => page.draft)),
      [...authorRoutes],
      [...dynamicRoutes].map(([file, pages]) => [
        file,
        pages.map((page) => [page.routeParameters, routeOfPage(page)]),
      ]),
      [...mountedAssets],
      [...localAssets.paths],
      origins,
      renderPlan,
    ]),
  )
  // Components run project code, so their projections are reused only while that code is unchanged.
  const components = componentRegistry(
    definition.components,
    semanticComponents,
    discoverConfig(snapshot.files).entry,
    definition.examples,
  )
  const examples = components.get("Example")?.exampleAssets
  const conditionalExamples = examples && [...examples.values()].some(({ example }) => example.when)
  const componentsRevision = components.size ? collectionHost.get(definition)?.revision : ""
  const hostRoot = collectionHost.get(definition)?.root
  const packages =
    hostRoot && (definition.packageIncludes || definition.federation)
      ? packageIncludes(
          hostRoot,
          definition.packageIncludes ?? {},
          definition.federation,
          authorRoutes,
        )
      : undefined
  const resolvePackageInclude = packages?.include
  const resolveLink = (
    source: string,
    url: string,
    routeParameters?: PageInput["routeParameters"],
  ) => {
    function routeForFile(file: string) {
      const candidates = dynamicRoutes
        .get(file)
        ?.filter((target) => routeMatches(routeParameters, target))
      if (candidates?.length === 1) return routeOfPage(candidates[0]!)
      return authorRoutes.get(file)
    }
    if (/^(?:[a-z][a-z0-9+.-]*:|[/?#])/i.test(url)) return url
    const [path, suffix] = /^([^?#]*)(.*)$/.exec(url)!.slice(1) as [string, string]
    const sourceDirectory = posix.dirname(source)
    let route = routeForFile(posix.join(sourceDirectory, path))
    const git = snapshot.files.get(source)?.git
    if (!route && !/%(?:2f|5c)/i.test(path)) {
      let decoded: string | undefined
      try {
        decoded = decodeURIComponent(path)
      } catch {
        /* Report an unresolved file link below. */
      }
      if (decoded !== undefined) {
        route = routeForFile(posix.join(sourceDirectory, decoded))
        if (!route && git)
          route = mountedAssets.get(`${git.source}:${posix.join(posix.dirname(git.path), decoded)}`)
      }
    }
    route ??= localAssets.resolve(source, path, restrictions.getStore())
    if (!route)
      throw new DocsError(
        "DOCS_REFERENCE_UNKNOWN",
        /\.(?:mdx?|json|tsx?)$/.test(path)
          ? `No published route for ${url}.`
          : `${url} is a relative file link. Put the file in public/ and link it by its site path, such as /${posix.basename(path)}.`,
        { source },
      )
    return route + suffix
  }
  const host = collectionHost.get(definition)
  const hostRevision = host?.revision
  const sectionGeneration = host && {
    executor: host.generationExecutor,
    authority: host.authority,
    revision: hostRevision,
  }
  function namedMetadataSchema(name: string, source: string) {
    const schema = Object.hasOwn(definition.metadataSchemas ?? {}, name)
      ? definition.metadataSchemas![name]
      : undefined
    if (!schema)
      throw new DocsError("DOCS_PAGE_INVALID", "Unknown metadata schema " + name + ".", {
        source,
        field: "metadataSchema",
      })
    return schema
  }
  const { namedValues, hasLayers: hasValueLayers } = scopedValues(snapshot, definition)

  const makeCompiler = (
    resolveDocumentInclude?: ResolveDocumentInclude,
    resolveFact?: ResolveMdxFact,
    facts?: Pick<ReturnType<typeof createSemanticReader>, "resolve">,
    dimensionRegistry?: {
      definitions: ReturnType<typeof createDimensionRegistry>["definitions"]
      projections: ReturnType<typeof createDimensionRegistry>["projections"]
    },
    routeParameters?: PageInput["routeParameters"],
    documentValues?: { params?: Arguments; props?: Arguments; state?: Arguments },
    captureTree?: (tree: NonNullable<IncludedMarkdown["tree"]>) => void,
  ) => {
    // The same source may resolve sibling links differently for each route binding.
    const revision = routeParameters
      ? digest(JSON.stringify([linkRevision, routeParameters]))
      : linkRevision
    const link = (source: string, url: string) => resolveLink(source, url, routeParameters)
    return createCompiler(read, fragments, link, {
      sectionGeneration,
      dimensionDefinitions: dimensionRegistry?.definitions,
      dimensionProjections: dimensionRegistry?.projections,
      includeDrafts,
      parsePlainMarkdown: options?.parsePlainMarkdown,
      entryDefaults(scope, entry) {
        if ("file" in entry) return entry
        return applyFolderDefaults(
          entry,
          discovery.defaultsFor(scope, entry.source),
          entry.source ?? scope,
        )
      },
      async validateEntryMetadata(scope, entry) {
        if (!entry.metadataSchema || "file" in entry) return entry
        const file = entry.source ?? scope + "/" + entry.id
        const effective = entry.meta ?? {}
        const meta = await validateFrontmatter(
          namedMetadataSchema(entry.metadataSchema, file),
          { scope, id: entry.id, dimensions: entry.dimensions ?? {}, file },
          "",
          { fields: effective },
        )
        return meta === undefined
          ? entry
          : {
              ...entry,
              meta: {
                ...(effective.layout !== undefined && { layout: effective.layout }),
                ...meta,
              },
            }
      },
      contextBridge: definition.site?.context,
      values: {
        ...definition.values,
        ...(routeParameters && {
          resources: { ...definition.values?.resources, route: { params: routeParameters } },
        }),
        ...documentValues,
        context: {
          ...Object.fromEntries(
            (definition.site?.context?.keys ?? []).map((key) => [key.id, key.default]),
          ),
          ...definition.values?.context,
        },
      },
      ...(hasValueLayers && { namedValues }),
      renderPlan,
      editorSource,
      documentProps: documentValues?.props,
      captureTree,
      dimensions,
      routes: { editions: style.editions, omit: style.omit },
      get linkRevision() {
        // Collections share this compiler, but their declared asset inputs can differ.
        return localAssets.paths.size && restrictions.getStore() ? undefined : revision
      },
      facts,
      projections: definition.registry?.projections,
      components,
      componentsRevision,
      resolvePackageInclude,
      resolveDocumentInclude,
      resolveCode(path, region, at) {
        return capturedCodeSource(
          (file) => {
            if (authorRoutes.has(file) || dynamicRoutes.has(file))
              throw new DocsError(
                "DOCS_CONTENT_REFERENCE",
                "Use an Include to compose a published document.",
                at,
              )
            return read(file)
          },
          path,
          region,
          at,
        )
      },
      resolveFact,
      validateAccess: (rules, source) => validateAccessRules(rules, definition.access, source),
      recordAccessContexts: !!definition.access,
    })
  }
  const compiler = makeCompiler()

  async function binding(id: string) {
    if (!Object.hasOwn(registry, id))
      throw new DocsError("DOCS_TEMPLATE_UNKNOWN", `Unknown template binding ${id}.`)
    const collection = registry[id as keyof typeof registry]
    const file = collection.templateConfig
    const ids = collection.template.sections.map((section) => section.id)
    let config: unknown = {}
    if (file) {
      try {
        config = JSON.parse((await read(file)).text)
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error
        throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", error.message, { source: file })
      }
    }
    return {
      collection,
      file,
      ids,
      config: validateConfig(ids, config, file ?? collection.template.source),
    }
  }

  async function templateRevision(template: {
    source: string
    revision?: string
    ancestors?: readonly { id: string; source: string; revision?: string }[]
  }) {
    const own = template.revision ?? (await read(template.source)).revision
    if (!template.ancestors?.length) return own
    const parents = await Promise.all(
      template.ancestors.map(async (item) => [
        item.id,
        item.source,
        item.revision ?? (await read(item.source)).revision,
      ]),
    )
    return digest(canonicalJson([parents, template.source, own]))
  }

  /** Site links among `documents` that resolve to nothing, as builds check them. `check` limits whose links are read. */
  function siteLinks(
    documents: readonly Document[],
    check?: (document: Document) => boolean,
  ): BrokenLink[] {
    const assetPaths = new Set(
      [...snapshot.publicAssets.keys()].map((path) => path.slice("public".length)),
    )
    for (const path of definition.sourceAssets?.keys() ?? []) assetPaths.add("/" + path)
    for (const path of localAssets.paths.values()) assetPaths.add("/" + path)
    return brokenLinks(
      documents,
      projectRedirects(
        documents,
        definition.redirects,
        definition.editions,
        dimensions,
        definition.urls,
      ),
      assetPaths,
      undefined,
      { checkImages: false, check },
    )
  }

  const discoveredByFile = new Map(
    snapshotFiles(snapshot).map((input) => [input.source ?? input.path, input]),
  )
  /** The project's frontmatter schema checks a discovered page and supplies its meta, defaults applied. */
  async function validatePage<P extends (typeof pages)[number]>(
    page: P,
    text = candidate?.file === page.file ? candidate.text : snapshot.files.get(page.file)?.text,
  ): Promise<P> {
    const schema = page.metadataSchema
      ? namedMetadataSchema(page.metadataSchema, page.file)
      : definition.frontmatter
    const source = discoveredByFile.get(page.file)
    const authored = source?.authored
    if (!schema || (!source && !page.file.startsWith("content/")) || text === undefined) return page
    const meta = await validateFrontmatter(
      schema,
      { scope: page.scope, id: page.id, dimensions: page.dimensions ?? {}, file: page.file },
      text,
      authored,
      (source?.path ?? page.file).endsWith(".doc.json"),
      page.defaultOrigins
        ? {
            template: page.meta?.template,
            layout: page.meta?.layout,
            theme: page.meta?.theme,
            dimensions: page.dimensions,
            references: page.references,
          }
        : undefined,
      source?.pageMetadata?.fields,
    )
    if (meta === undefined) return page
    const { meta: _previous, ...rest } = page as P & { meta?: unknown }
    for (const field of ["template", "layout", "theme", "presentation"] as const) {
      if (!page.defaultOrigins?.some((origin) => origin.field === field)) continue
      if (page.meta?.[field] === undefined) delete meta[field]
      else meta[field] = page.meta[field]
    }
    return (Object.keys(meta).length ? { ...rest, meta } : rest) as P
  }

  async function compile(
    options: { checkLinks?: boolean; draftPage?: PageInput; previewRoute?: string } = {},
  ): Promise<Document[]> {
    let previewRoute = options.previewRoute
    // Navigation links to headings need their text and anchor IDs in every edition.
    const navigationBodies = new Set<string>()
    function visit(node: import("@docs-sdk-dev/core").NavigationDefinition | { kind: "auto" }) {
      if (node.kind === "document" && (node.anchor || node.ref.section))
        navigationBodies.add(node.ref.scope + "/" + node.ref.id)
      if (node.kind === "query") previewRoute = undefined
      if (node.kind === "directory" || node.kind === "group") node.children?.forEach(visit)
    }
    if (previewRoute)
      for (const view of Object.values(definition.site?.navigation?.views ?? {}))
        if (!("records" in view)) view.forEach(visit)
    const needsBody = (page: { scope: string; id: string }) =>
      navigationBodies.has(page.scope + "/" + page.id)
    const draftPage = options.draftPage
    const inputs = await Promise.all(
      pages
        .filter((page) => !draftPage || page.file !== draftPage.file)
        .map((page) => validatePage(page)),
    )
    if (draftPage) inputs.push(draftPage)
    const { pages: validated, overlays } = entryOverlays(inputs)
    const nativePages = validated.filter((page) => "content" in page && page.content)
    const nativeEntities = new Map(
      nativePages.map((page) => {
        const content = page.content!
        const data =
          page.access === undefined &&
          page.editionAccess === undefined &&
          !page.inheritedAccess?.length &&
          page.sectionAccess === undefined &&
          !content.blocks.some((block) => block.access !== undefined)
            ? content
            : {
                schemaVersion: content.schemaVersion,
                blocks: content.blocks.map(({ access: _access, ...block }) => block),
                ...(content.parameters && { parameters: content.parameters }),
              }
        return [
          documentKey(page),
          {
            id: "fragment:" + page.scope + "/" + page.id,
            type: "fragment" as const,
            context: page.dimensions ?? {},
            data,
            ...(page.contentDependencies?.length && {
              relations: page.contentDependencies.map((target) => ({
                type: "derivedFrom" as const,
                target,
              })),
            }),
            provenance: [
              {
                source: page.file,
                revision:
                  candidate?.file === page.file
                    ? digest(candidate.text)
                    : (("sourceRevision" in page ? page.sourceRevision : undefined) ??
                      snapshot.files.get(page.file)?.revision),
              },
            ],
          },
        ] as const
      }),
    )
    // Collections can resolve captured provider and native facts before generated pages are assembled.
    let available: ReturnType<typeof createSemanticReader> | undefined
    let scoped: ReturnType<typeof createDimensionRegistry> | undefined
    const compiler = makeCompiler(
      undefined,
      undefined,
      {
        resolve(id, context) {
          if (!available) {
            const inputs = [
              ...(definition.entities ?? []),
              ...(definition.privateFacts ?? []),
              ...nativeEntities.values(),
            ].map((entity) => ({ ...entity, relations: undefined }))
            const result = buildSemanticIndex([], {
              digest,
              registry: definition.registry,
              entities: inputs,
            })
            if (result.diagnostics.length) {
              const first = result.diagnostics[0]!
              throw new DocsError(first.code, first.message, { source: first.source })
            }
            available = createSemanticReader(result.index)
          }
          return available.resolve(id, context)
        },
      },
      {
        definitions: (identity) => scoped?.definitions(identity) ?? [],
        projections: (identity, keys, fixed) =>
          scoped?.projections(identity, keys, fixed) ?? { current: {}, variants: [] },
      },
    )
    const generated = generatedCompiler(compiler, overlays, digest)
    const orderFiles = new Set(
      Object.values(registry).flatMap((collection) =>
        collection.templateConfig ? [collection.templateConfig] : [],
      ),
    )
    const collections = Object.values(registry)
    const host = collectionHost.get(definition)
    assemblies?.retainCollections(
      collections.filter((collection) => collection.cache).map((collection) => collection.id),
    )

    // Discover every edition before projection. A warm collection can supply metadata from the exact input snapshot
    // that produced it. Its projection also depends on declarations contributed by its siblings.
    const prepared = await Promise.all(
      collections.map(async (collection) => {
        const current = await binding(collection.id)
        const options = {
          config: current.config,
          definitionRevision: await templateRevision(collection.template),
        }
        const cache = collection.cache
        const allowed = cache && new Set(cache.inputs)
        if (
          cache &&
          (!cache.revision ||
            allowed!.size !== cache.inputs.length ||
            cache.inputs.some((input) => !input))
        )
          throw new DocsError(
            "DOCS_PROJECT_INVALID",
            "A cached collection needs a revision and distinct input paths.",
            { source: collection.id },
          )
        const captured =
          cache &&
          (await Promise.all(
            cache.inputs.map(async (source) => {
              const file = await read(source)
              return [source, file.revision, file.git]
            }),
          ))
        function run<T>(callback: () => Promise<T>) {
          const verified = () => (host ? host.verifyResult(callback) : callback())
          return allowed ? restrictions.run(allowed, verified) : verified()
        }
        const reuse =
          cache && assemblies && host?.revision && !resolvePackageInclude && !overlays.size
        const inputs = () => {
          const producer = reuse && host.collectionRevision(orderFiles)
          return producer
            ? digest(
                JSON.stringify([
                  producer,
                  cache!.revision,
                  requiredScopeRevision,
                  captured,
                  style,
                  linkRevision,
                  options,
                  definition.entities,
                  [...nativeEntities.values()].map((entity) => entity.provenance),
                ]),
              )
            : undefined
        }
        const cached = reuse ? assemblies.collectionMetadata(collection.id, inputs()) : undefined
        const records =
          !cached && collection.discover
            ? await run(() => collection.discover!(compiler, options))
            : undefined
        const entries = records?.map((entry) => ({
          ...entry,
          key: documentKey(entry.identity),
          route: editionRoute(entry.identity, entry.slug ?? entry.identity.id, style),
          generated: collection.generated,
          options,
        }))
        return {
          pending: cache && !previewRoute ? undefined : entries,
          metadata: cached ?? entries ?? [],
          assemble(projection: string) {
            const active = collection.generated ? generated : compiler
            const compile = () =>
              run(() =>
                records
                  ? Promise.all(records.map((entry) => entry.compile(active, options)))
                  : collection.compile(active, options),
              )
            return reuse
              ? assemblies.collection(collection.id, inputs, projection, compile)
              : compile()
          },
        }
      }),
    )
    const discovered = prepared.map((group) => group.pending)
    // All authored and generated identities are known before projections run, including declarations from another edition.
    const pageEditions = validated.map((page) => ({
      identity: { scope: page.scope, id: page.id, dimensions: page.dimensions ?? {} },
      route: routeOfPage(page),
      availability: page.availability,
      when: page.when,
      file: page.file,
    }))
    const localDeclarations = validated.flatMap((page) =>
      documentDimensions(page.scope, page, page.file),
    )
    const entries = prepared.flatMap<
      Pick<Document, "identity" | "route" | "dimensionDeclarations" | "when" | "availability">
    >((group) => group.metadata)
    const declarations = [
      ...(definition.dimensionDeclarations ?? []),
      ...localDeclarations,
      ...Array.from(overlays.values()).flatMap((overlay) => overlay.dimensionDeclarations),
      ...entries.flatMap((entry) => entry.dimensionDeclarations ?? []),
    ]
    scoped =
      declarations.length ||
      pageEditions.some((page) => page.availability !== undefined || page.when !== undefined) ||
      entries.some(({ when, availability }) => when !== undefined || availability !== undefined) ||
      Object.values(policy.axes ?? {}).some((axis) => axis.derivation)
        ? createDimensionRegistry([...pageEditions, ...entries], declarations, {
            ...policy,
            order: dimensions ?? [],
            axes: policy.axes ?? {},
          })
        : undefined
    const outputs: Document[][] = await Promise.all(
      prepared.map((group) => {
        if (group.pending) return []
        const visible = scoped && group.metadata.map(({ identity }) => scoped.definitions(identity))
        return group.assemble(visible ? digest(canonicalJson(visible)) : "")
      }),
    )
    const owners = [...outputs.flat(), ...discovered.flatMap((entries) => entries ?? [])]
    const pageReads = validated.map((page) =>
      markdownDependencies(page.text ?? snapshot.files.get(page.file)?.text ?? "", page.file),
    )
    const bindings = pageReads.some((reads) => reads.facts)
    const factIndex =
      nativeEntities.size ||
      bindings ||
      discovered.some((entries) => entries?.length) ||
      validated.some((page) => page.meta?.template || page.parts?.length)
        ? buildSemanticIndex([], {
            digest,
            registry: definition.registry,
            entities: [
              ...(definition.entities ?? []),
              ...(definition.privateFacts ?? []),
              ...owners.flatMap((page) => page.entities ?? []),
              ...nativeEntities.values(),
            ],
          })
        : undefined
    if (factIndex?.diagnostics.length) {
      const first = factIndex.diagnostics[0]!
      throw new DocsError(first.code, first.message, { source: first.source })
    }
    const imported = await packages?.loadFacts()
    if (factIndex && imported?.size) {
      const local = new Set([
        ...factIndex.index.entities.map((entity) => entity.id),
        ...validated.map(documentEntityId),
        ...owners.map((page) => documentEntityId(page.identity)),
      ])
      for (const entity of imported.values()) {
        if (local.has(entity.id))
          throw new DocsError(
            "DOCS_CONTENT_REFERENCE",
            "Imported fact conflicts with a local entity: " + entity.id,
            { source: "docs.config.ts" },
          )
        factIndex.index.entities.push(entity)
      }
    }
    const facts = factIndex && createSemanticReader(factIndex.index)
    const resolveFact: ResolveMdxFact = (ref, selector, pin, context, source) => {
      let entity = ref
      if (selector === "") {
        const match = /^([^.]+)\.props\.([^.]+)\.(.+)$/.exec(ref)
        if (!match)
          throw new DocsError(
            "DOCS_CONTENT_SELECTOR",
            "Value needs a typed ref and select, or Component.props.name.field.",
            { source },
          )
        const candidates = (factIndex?.index.entities ?? []).filter(
          (item) =>
            item.type === "component" &&
            item.variants.some((v) => (v.data as { name?: string }).name === match[1]) &&
            facts?.resolve(item.id, context).status === "exact",
        )
        if (candidates.length !== 1)
          throw new DocsError(
            "DOCS_CONTENT_REFERENCE",
            ref +
              ": " +
              (candidates.length
                ? "ambiguous: " + candidates.map((c) => c.id).join(", ")
                : "not-found"),
            { source },
          )
        entity = "prop:" + candidates[0]!.id.slice("component:".length) + "#" + match[2]
        selector = match[3]
      }
      const result = facts?.resolve(entity, context)
      if (!result || result.status !== "exact")
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          entity + ": " + (result?.status ?? "not-found"),
          { source },
        )
      const value = result.value
      if (pin !== undefined && value.factRevision !== pin)
        throw new DocsError("DOCS_CONTENT_PIN", "Stale fact pin for " + entity + ".", { source })
      const data = value.data as { name?: unknown; method?: unknown; path?: unknown } | null
      const text =
        selector !== undefined
          ? selectFactValue(value.data, entity, selector, source)
          : typeof data?.name === "string"
            ? data.name
            : entity.startsWith("api:") &&
                typeof data?.method === "string" &&
                typeof data.path === "string"
              ? data.method + " " + data.path
              : entity
      const candidates = owners.filter((doc) => doc.entities?.some((item) => item.id === entity))
      const owner = resolveContext(
        candidates.map((doc) => ({ doc, context: doc.identity.dimensions })),
        context,
      )
      const authored =
        owner.status === "exact" &&
        validated.find((page) => documentKey(page) === owner.value.doc.key)
      const url =
        owner.status === "exact"
          ? (authored && routeOfPage(authored)) || owner.value.doc.route
          : undefined
      return {
        entity,
        text,
        context: value.context,
        provenance: value.provenance,
        ...(imported?.has(entity) && { reference: value.externalReferences?.[0] }),
        ...(selector === undefined && url && { url }),
      }
    }
    type Pending = DiscoveredEntry & {
      key: string
      generated?: boolean
      options: Parameters<ReturnType<typeof createCompiler>["collection"]>[2]
    }
    type Member = { page?: PageInput; generated?: Document; pending?: Pending }
    const local = new Map<string, ({ context: Record<string, string> } & Member)[]>()
    function register(
      identity: { scope: string; id: string; dimensions?: Record<string, string> },
      target: Member,
    ) {
      const ref = identity.scope + "/" + identity.id
      const group = local.get(ref) ?? []
      group.push({ context: identity.dimensions ?? {}, ...target })
      local.set(ref, group)
    }
    const localFiles = new Map<string, (typeof validated)[number][]>()
    for (const page of validated) {
      const pages = localFiles.get(page.file) ?? []
      pages.push(page)
      localFiles.set(page.file, pages)
    }
    const authoredKeys = new Set(
      validated.map((page) =>
        documentKey({ scope: page.scope, id: page.id, dimensions: page.dimensions ?? {} }),
      ),
    )
    const shared = new Map<string, PageInput>()
    for (const page of validated) register(page, { page })
    function sharedPage(file: string) {
      const cached = shared.get(file)
      if (cached) return cached
      if (!/^content\/(?:[^/]+\/)*_shared\/(?:[^/]+\/)*[^/]+\.mdx?$/.test(file)) return
      const captured = snapshot.files.get(file)
      if (!captured) return
      const path = file.replace(/^content\/(?:pages\/)?/, "")
      const page = readPage(
        path.replace(/(^|\/)_shared(?=\/)/g, "$1shared"),
        captured.text,
        file,
        undefined,
        true,
        (scope) => discovery.defaultsFor(scope, file),
      )
      if (
        page.access ||
        page.editionAccess ||
        page.sectionAccess ||
        page.inheritedAccess?.length ||
        page.meta?.template ||
        page.meta?.overlay
      )
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "Shared source must be a public Markdown document.",
          { source: file },
        )
      shared.set(file, page)
      return page
    }
    for (const group of outputs)
      for (const generated of group)
        if (!authoredKeys.has(generated.key)) register(generated.identity, { generated })
    for (const group of discovered)
      for (const pending of group ?? [])
        if (!authoredKeys.has(pending.key)) register(pending.identity, { pending })
    const compiledTrees = new WeakMap<Document, NonNullable<IncludedMarkdown["tree"]>[]>()
    type Node = PageInput | Pending
    type IncludeParams = NonNullable<ProjectDefinition["values"]>["params"]
    const completed = new Map<Node, Map<string, Document>>()
    function remember(node: Node, params: IncludeParams, includeContext?: Context) {
      let entries = completed.get(node)
      if (!entries) completed.set(node, (entries = new Map()))
      const key = includeContext
        ? canonicalJson([params ?? {}, includeContext])
        : params
          ? canonicalJson(params)
          : ""
      return {
        read() {
          return entries.get(key)
        },
        store(document: Document) {
          entries.set(key, document)
        },
      }
    }
    const name = (node: Node) => ("file" in node ? node.file : node.key)
    function scopeCompiler(
      node: Node,
      chain: readonly Node[],
      documentValues?: { params?: Arguments; props?: Arguments; state?: Arguments },
      captureTree?: (tree: NonNullable<IncludedMarkdown["tree"]>) => void,
      observeInclude?: (document: Document) => void,
      includeContext?: Context,
    ) {
      const routeParameters = "file" in node ? node.routeParameters : undefined
      if (chain.includes(node))
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "Document include cycle: " + [...chain, node].map(name).join(" → "),
          { source: name(node) },
        )
      return makeCompiler(
        async (target, context, source) => {
          const at = { source, line: target.line }
          // Carry a selected branch into nested references, never into the containing document.
          context = { ...includeContext, ...context, ...target.dimensions }
          const relative = /^\.\.?\//.test(target.ref)
          const file = relative
            ? posix.normalize(posix.join(posix.dirname(source), target.ref))
            : undefined
          if (file !== undefined && (!isSourceAssetPath(file) || /[?#]/.test(file)))
            throw new DocsError(
              "DOCS_CONTENT_REFERENCE",
              "Include src must resolve to a project file.",
              at,
            )
          const reference = target.ref
          const filePages =
            file === undefined
              ? []
              : (localFiles.get(file) ?? []).filter((page) => routeMatches(routeParameters, page))
          const reusable =
            file !== undefined && !localFiles.has(file) && !draftFiles.has(file)
              ? sharedPage(file)
              : undefined
          const candidates =
            file === undefined
              ? (local.get(target.ref.replace(/^document:/, "")) ?? [])
              : [...filePages, ...(reusable ? [reusable] : [])].flatMap((page) =>
                  page
                    ? [
                        { context: page.dimensions ?? {}, page } satisfies Member & {
                          context: Record<string, string>
                        },
                      ]
                    : [],
                )
          const pins = Object.entries(target.dimensions ?? {})
          const matching = pins.length
            ? candidates.filter(({ context: dimensions, page }) =>
                pins.every(
                  ([name, value]) =>
                    dimensions[name] === value ||
                    (dimensions[name] === undefined &&
                      page &&
                      !page.contextScope?.locked?.includes(name) &&
                      scoped
                        ?.definitions(page)
                        .some(
                          (axis) =>
                            axis.name === name &&
                            axis.kind === "preference" &&
                            axis.values.includes(value),
                        )),
                ),
              )
            : candidates
          const found = resolveContext<Member & { context: Record<string, string> }>(
            matching,
            context,
          )
          if (found.status !== "exact")
            throw new DocsError(
              "DOCS_CONTENT_REFERENCE",
              (
                file !== undefined
                  ? draftFiles.has(file)
                  : draftRefs.has(target.ref.replace(/^document:/, ""))
              )
                ? "A published document cannot include a draft: " + target.ref
                : target.ref +
                    ": " +
                    (pins.length
                      ? "No compatible document variant explicitly declares " +
                        pins.map(([name, value]) => name + "=" + value).join(", ") +
                        " (" +
                        found.status +
                        ")."
                      : found.status),
              at,
            )
          const { generated, pending, page } = found.value
          if (target.args && !page)
            throw new DocsError(
              "DOCS_CONTENT_ARGUMENT",
              "This target has no declared document props.",
              at,
            )
          const preserveTree =
            page &&
            !page.parts &&
            !page.content &&
            !page.meta?.template &&
            (!target.section || target.section === "body")
          const included =
            generated ??
            (pending
              ? await compileEntry(pending, [...chain, node])
              : await compilePage(
                  page!,
                  [...chain, node],
                  target.args,
                  preserveTree,
                  target.inputs,
                  at,
                  target.dimensions || includeContext ? context : undefined,
                ))
          let doc = included
          if (included.contextVariants?.length) {
            observeInclude?.(included)
            doc =
              selectContextProjection(included.contextVariants, context, included.contextDefaults)
                ?.document ?? included
          }
          const section = target.section && doc.sections.find((item) => item.id === target.section)
          if (target.section && !section)
            throw new DocsError(
              "DOCS_CONTENT_REFERENCE",
              "Missing section " + target.section + " in " + reference,
              { source },
            )
          const artifacts = (section ? [section] : doc.sections).flatMap((item) => item.artifacts)
          const tree =
            preserveTree && artifacts.length === 1
              ? structuredClone(compiledTrees.get(doc)?.[0])
              : undefined
          if (
            !tree &&
            (target.inputs ||
              artifacts.some((item) => item.islands?.length || item.embeddedExamples?.length))
          )
            throw new DocsError(
              "DOCS_CONTENT_REFERENCE",
              "This Include target cannot preserve its interactive content.",
              at,
            )
          if (
            reusable &&
            (doc.accessOrigins?.length || artifacts.some((item) => item.access?.length))
          )
            throw new DocsError(
              "DOCS_ACCESS_UNSUPPORTED",
              "Shared sources cannot contain restricted sections.",
              at,
            )
          if (tree && !section && !reusable)
            tree.children.unshift({
              type: "heading",
              depth: 1,
              children: [{ type: "text", value: doc.title }],
            })
          return {
            markdown: section
              ? sectionMarkdown(section)
              : reusable
                ? doc.sections.map(sectionMarkdown).join("\n")
                : documentMarkdown(doc),
            ...(tree && {
              tree,
              mountLink: (href: string) =>
                href.startsWith("#") ? undefined : resolveLink(page!.file, href),
            }),
            url: doc.route,
            references: artifacts.flatMap((item) => item.externalReferences ?? []),
            valueReads: artifacts.flatMap((item) => item.valueReads ?? []),
            provenance: [...doc.provenance, ...artifacts.flatMap((item) => item.provenance)],
            losses: artifacts.flatMap((item) => item.losses ?? []),
            derivedFrom: reusable
              ? undefined
              : section
                ? sectionEntityId(doc.identity, section.id)
                : documentEntityId(doc.identity),
            ...(reusable && {
              dependencies: artifacts.flatMap((item) => item.derivedFrom ?? []),
            }),
            dependencyContext: doc.identity.dimensions,
          }
        },
        resolveFact,
        facts,
        scoped,
        routeParameters,
        documentValues,
        captureTree,
      )
    }
    async function compileEntry(
      entry: Pending,
      chain: readonly Node[] = [],
      params?: IncludeParams,
    ): Promise<Document> {
      const memo = remember(entry, params)
      const cached = memo.read()
      if (cached) return cached
      const compiler = scopeCompiler(entry, chain, params ? { props: params } : undefined)
      const build = () =>
        entry.compile(
          entry.generated ? generatedCompiler(compiler, overlays, digest) : compiler,
          entry.options,
        )
      const document = await (host ? host.verifyResult(build) : build())
      attachImports(document, entry.key)
      memo.store(document)
      return document
    }
    function templateDataPath(source: string) {
      const path = source.replace(/\.template\.(?:[cm]?[jt]s|json)$/, ".data.json")
      return path === source ? undefined : path
    }
    async function compilePage(
      page: PageInput,
      chain: readonly Node[] = [],
      args?: Arguments,
      captureTree = false,
      inputs?: DocumentInputs,
      location?: { source: string; line?: number },
      includeContext?: Context,
    ): Promise<Document> {
      const memo = remember(page, args, includeContext)
      const cached = !inputs && memo.read()
      if (cached && (!captureTree || compiledTrees.has(cached))) return cached
      const literalParams =
        args && !inputs && !page.props && !page.content?.parameters && definition.values?.params
          ? { ...definition.values.params, ...args }
          : undefined
      const propArgs = literalParams ? undefined : args
      const props = await bindDocumentProps(page, propArgs, location)
      const values = {
        ...(literalParams && { params: literalParams }),
        ...(props && { props }),
        ...(page.state && { state: page.state }),
      }
      const raw = page.text ?? snapshot.files.get(page.file)?.text
      const axes = scoped?.definitions(page) ?? []
      const selectedInputs =
        includeContext &&
        Object.fromEntries(
          Object.entries(includeContext).filter(
            ([name, value]) =>
              !Object.hasOwn(page.dimensions ?? {}, name) &&
              !page.contextScope?.locked?.includes(name) &&
              axes.some((axis) => axis.name === name && axis.values.includes(value)),
          ),
        )
      const selectedPage =
        selectedInputs && Object.keys(selectedInputs).length
          ? {
              ...page,
              contextScope: {
                ...page.contextScope,
                values: { ...page.contextScope?.values, ...selectedInputs },
              },
            }
          : page
      const inherited = { ...page.dimensions, ...selectedPage.contextScope?.values }
      const template =
        typeof page.meta?.template === "string" && definition.templates?.get(page.meta.template)
      const path = template && templateDataPath(template.source)
      const bindingKind = sourceBindingKind(page)
      const source = bindingKind ? await definition.pageSource?.(page, bindingKind) : undefined
      const keys = new Set([...(path ? dataFiles.axes(path) : []), ...(source?.axes ?? [])])
      const conditionKeys = new Set<string>()
      if (template)
        for (const section of template.sections)
          conditionReferences(
            section.when,
            (message) => {
              throw new DocsError("DOCS_CONTEXT_CONTENT_INVALID", message, {
                source: template.source,
                section: section.id,
              })
            },
            (name) => conditionKeys.add(name),
          )
      const conditionalParts =
        page.parts?.flatMap((part) => {
          const asset =
            "exampleRef" in part && part.exampleRef
              ? resolveExampleAsset(examples, part.exampleRef, { source: page.file })?.example
              : "example" in part
                ? part.example
                : undefined
          return asset?.when ? [asset.when] : []
        }) ?? []
      const selected = new Set(
        axes
          .filter(({ name, kind }) => keys.has(name) && kind === "preference")
          .map(({ name }) => name),
      )
      for (const name of conditionKeys) selected.add(name)
      function observeExample(when: Condition, source: string) {
        conditionReferences(
          when,
          (message) => {
            throw new DocsError("DOCS_CONTEXT_CONTENT_INVALID", message, { source })
          },
          (name, values) => {
            const axis = axes.find((axis) => axis.name === name)
            if (!axis || values.some((value) => !axis.values.includes(value)))
              throw new DocsError(
                "DOCS_CONTEXT_CONTENT_INVALID",
                "Example condition needs declared values for " + name + ".",
                { source },
              )
            selected.add(name)
          },
        )
      }
      for (const when of conditionalParts) observeExample(when, page.file)
      function observeInclude(document: Document) {
        const inheritedAxes = scoped?.definitions(document.identity)
        const contexts = [
          document.contextDefaults ?? {},
          ...(document.contextVariants ?? []).map(({ context }) => context),
        ]
        for (const axis of axes)
          if (
            inheritedAxes?.some(({ id }) => id === axis.id) &&
            contexts.some((context) => Object.hasOwn(context, axis.name))
          )
            selected.add(axis.name)
      }
      const compiler = captureTree
        ? undefined
        : scopeCompiler(page, chain, values, undefined, observeInclude, includeContext)
      async function build(input: PageInput, context: Context) {
        const trees: NonNullable<IncludedMarkdown["tree"]>[] = []
        const viewCompiler =
          compiler ??
          scopeCompiler(
            page,
            chain,
            values,
            (tree) => trees.push(structuredClone(tree)),
            observeInclude,
            includeContext,
          )
        const document = await compileAuthored(
          input,
          viewCompiler,
          context,
          source?.select(context),
          propArgs,
          inputs,
          observeExample,
        )
        attachImports(document, page.file)
        if (captureTree) compiledTrees.set(document, trees)
        return document
      }
      let document: Document
      for (;;) {
        const keyCount = selected.size
        const conditions =
          raw !== undefined
            ? contextualMarkdown(
                raw,
                page.file,
                axes,
                inherited,
                scoped &&
                  ((keys, fixed) =>
                    scoped!.projections(page, new Set([...keys, ...selected]), fixed)),
                conditionalExamples
                  ? (ref): Condition | undefined =>
                      resolveExampleAsset(examples, ref, { source: page.file })?.example.when
                  : undefined,
              )
            : undefined
        const dataContexts =
          !conditions && scoped && selected.size
            ? scoped.projections(page, selected, inherited)
            : undefined
        const current = conditions?.context ?? dataContexts?.current ?? {}
        const variants =
          conditions?.variants ??
          dataContexts?.variants.map((variant) => ({ ...variant, text: raw })) ??
          []
        document = await build(
          conditions ? { ...selectedPage, text: conditions.text } : selectedPage,
          { ...selectedInputs, ...current },
        )
        if (selected.size !== keyCount) continue
        if (variants.length) {
          document.contextDefaults = current
          document.contextVariants = await Promise.all(
            variants.map(async ({ context, requested, text }) => {
              const variant = await build(
                {
                  ...selectedPage,
                  text,
                  contextScope: {
                    ...selectedPage.contextScope,
                    values: { ...selectedPage.contextScope?.values, ...requested },
                  },
                },
                { ...selectedInputs, ...context },
              )
              variant.contextScope = document.contextScope
              return { context, document: variant }
            }),
          )
        }
        if (selected.size === keyCount) break
      }
      if (!inputs) memo.store(document)
      return document
    }
    const privateIds = new Set(definition.privateFacts?.map((fact) => fact.id))
    const publicVariants = new Set(
      [
        ...(definition.entities ?? []),
        ...owners.flatMap((owner) => owner.entities ?? []),
        ...nativeEntities.values(),
      ]
        .filter((fact) => privateIds.has(fact.id))
        .map((fact) => canonicalJson([fact.id, fact.context ?? {}])),
    )
    function attachImports(document: Document, source: string) {
      if (!privateIds.size && !imported?.size) return
      for (const section of document.sections)
        for (const artifact of section.artifacts) {
          const localEvidence =
            artifact.derivedFrom?.filter((id) => {
              if (imported?.has(id)) return true
              if (!privateIds.has(id)) return false
              const selected = facts?.resolve(id, document.identity.dimensions)
              return (
                selected?.status === "exact" &&
                !publicVariants.has(canonicalJson([id, selected.value.context]))
              )
            }) ?? []
          if (!localEvidence.length) continue
          const ids = new Set(localEvidence)
          artifact.derivedFrom = artifact.derivedFrom!.filter((id) => !ids.has(id))
          for (const id of ids) {
            const resolved = facts!.resolve(id, document.identity.dimensions)
            if (resolved.status !== "exact")
              throw new DocsError("DOCS_CONTENT_REFERENCE", "Unresolved imported fact: " + id, {
                source,
              })
            if (resolved.value.externalReferences?.length)
              artifact.externalReferences = [
                ...(artifact.externalReferences ?? []),
                ...resolved.value.externalReferences,
              ]
            for (const item of resolved.value.provenance)
              if (
                !artifact.provenance.some(
                  (p) => p.source === item.source && p.revision === item.revision,
                )
              )
                artifact.provenance.push(item)
          }
        }
    }
    async function compileAuthored(
      page: (typeof validated)[number],
      compiler: ReturnType<typeof makeCompiler>,
      context: Record<string, string>,
      bound:
        | ReturnType<
            NonNullable<Awaited<ReturnType<NonNullable<ProjectDefinition["pageSource"]>>>>["select"]
          >
        | undefined,
      args?: Arguments,
      inputs?: DocumentInputs,
      onExampleCondition?: (when: Condition, source: string) => void,
    ) {
      const native = nativeEntities.get(documentKey(page))
      if (page.meta?.template != null) {
        const { template: id, data, sections, sectionOrder } = page.meta
        const registered = typeof id === "string" && definition.templates?.get(id)
        if (!registered)
          throw new DocsError("DOCS_TEMPLATE_UNKNOWN", `Unknown page template ${String(id)}.`, {
            source: page.file,
          })
        const hasBody = Boolean(page.text?.trim() || page.content || page.parts?.length)
        const template =
          hasBody && !registered.sections.some((section) => section.id === "body")
            ? {
                ...registered,
                sections: [{ id: "body", build: () => null }, ...registered.sections],
              }
            : registered
        const ids = template.sections.map((section) => section.id)
        if (sections !== undefined && !record(sections))
          validateConfig(ids, { sections, order: sectionOrder }, page.file)
        const overrides = record(sections) ? { ...sections } : {}
        for (const [section, file] of authoredSections.get(
          page.file.replace(/(?:\.doc)?\.[^.]+$/, ""),
        ) ?? []) {
          const declaration = Object.hasOwn(overrides, section) ? overrides[section] : undefined
          if (declaration !== undefined && !record(declaration)) continue
          const explicit = record(declaration) ? declaration : undefined
          if (explicit?.replace !== undefined || explicit?.omit === true) continue
          if (!explicit?.position && !ids.includes(section))
            throw new DocsError(
              "DOCS_TEMPLATE_INVALID_CONFIG",
              "The template does not declare " + section + ". Give the new section a position.",
              { source: file },
            )
          Object.defineProperty(overrides, section, {
            value: { ...explicit, replace: { file } },
            enumerable: true,
          })
        }
        const config = validateConfig(ids, { sections: overrides, order: sectionOrder }, page.file)
        if (hasBody) {
          if (config.sections?.body)
            throw new DocsError(
              "DOCS_TEMPLATE_INVALID_CONFIG",
              "Page prose conflicts with the body section override.",
              { source: page.file },
            )
          config.sections = {
            ...config.sections,
            body: page.parts?.length
              ? { replace: false, after: page.parts }
              : {
                  replace: page.content ?? {
                    markdown: page.text!,
                    source: page.file,
                    ...(page.literal && { literal: true }),
                  },
                },
          }
        }
        const dataPath = templateDataPath(registered.source)
        const variant = dataPath
          ? dataFiles.select(dataPath, { ...page.dimensions, ...context })
          : undefined
        const assembled =
          bound || variant
            ? { ...bound?.data, ...variant?.data, ...dataFiles.fields(data, page.file) }
            : data
        const definitionRevision = await templateRevision(registered)
        const build = () =>
          compiler.collection(
            { id: template.id, scope: page.scope, template },
            [
              {
                ...page,
                source: page.file,
                data: assembled,
                ...((bound || variant) && {
                  provenance: [
                    ...(page.provenance ?? []),
                    ...(bound?.provenance ?? []).map((item) => ({
                      ...item,
                      revision: item.revision ?? snapshot.files.get(item.source)?.revision,
                    })),
                    ...(variant?.provenance ?? []),
                  ],
                }),
                ...(bound?.access.length && {
                  inheritedAccess: [...(page.inheritedAccess ?? []), ...bound.access],
                }),
              },
            ],
            { config, definitionRevision, conditionContext: context, onExampleCondition },
          )
        const host = collectionHost.get(definition)
        const [document] = await (host ? host.verifyResult(build) : build())
        return compiler.withNativeView(
          bound ? { ...document!, sourceBinding: bound.binding } : document!,
          page,
        )
      }
      const body = bound?.body
      const input =
        body && bound
          ? {
              ...page,
              parts: [
                {
                  ...body,
                  source:
                    ("source" in body ? body.source : undefined) ??
                    bound.provenance[0]?.source ??
                    page.file,
                },
              ],
              provenance: [
                ...(page.provenance ?? []),
                ...bound.provenance.map((item) => ({
                  ...item,
                  revision: item.revision ?? snapshot.files.get(item.source)?.revision,
                })),
              ],
              inheritedAccess: [...(page.inheritedAccess ?? []), ...bound.access],
            }
          : page
      const compiled = await compiler.page(input, native ? facts : undefined, args, inputs)
      return {
        ...compiled,
        ...(bound && { sourceBinding: bound.binding }),
        ...(native && { entities: [native] }),
      }
    }
    for (const [index, entries] of discovered.entries()) {
      if (entries)
        for (const entry of entries) {
          const summary =
            previewRoute &&
            entry.route !== previewRoute &&
            !needsBody(entry.identity) &&
            entry.describe &&
            !overlays.has(entry.key)
              ? entry.describe()
              : undefined
          outputs[index]!.push(summary ?? (await compileEntry(entry)))
        }
    }
    let publishedLocalAssets: Map<string, Uint8Array> | undefined
    function finishDocument(document: Document): Document {
      if (localAssets.paths.size) document = localAssets.attach(document, publishedLocalAssets)
      if (document.contextVariants)
        document = {
          ...document,
          contextVariants: document.contextVariants.map(({ context, document }) => ({
            context,
            document: finishDocument(document),
          })),
        }
      const axes = scoped
        ?.definitions(document.identity)
        .filter((axis) => axis.kind === "edition" && axis.derivation)
      if (axes?.length)
        document = {
          ...document,
          derivationDimensions: axes.map(({ name, values, default: defaultValue, derivation }) => ({
            name,
            values,
            default: defaultValue,
            derivation,
          })),
        }
      if (document.outline === undefined) return document
      const { outline, ...compiled } = document
      const source =
        document.defaultOrigins?.findLast(({ field }) => field === "outline")?.source ??
        document.provenance[0]?.source ??
        document.key
      return {
        ...compiled,
        outlineView: resolveOutlineSetting(outline, definition.outlineViews, source),
        ...(typeof outline === "string" && { outlineName: outline }),
      }
    }
    if (draftPage) return [finishDocument(await compilePage(draftPage))]
    const applied = new Set(
      outputs
        .flat()
        .filter((page) => page.origin?.kind === "overlay")
        .map((page) => page.key),
    )
    for (const [identity, overlay] of overlays)
      if (!applied.has(identity))
        throw new DocsError("DOCS_OVERLAY_ORPHAN", "No generated entry matches " + identity + ".", {
          source: overlay.file,
        })
    let factsRevision: string | undefined
    const persist =
      !definition.access &&
      !definition.privateFacts?.length &&
      !candidate &&
      !(includeDrafts && authoredPages.some((page) => page.draft))
    // A declarative composition can depend on any captured local source. Reuse it only at the exact snapshot.
    const compositionRevision =
      persist &&
      assemblies?.persistent &&
      !collections.length &&
      !nativeEntities.size &&
      !definition.registry?.ordered.length &&
      !discoverConfig(snapshot.files).entry &&
      ![...snapshot.files.keys()].some(
        (path) => !path.startsWith("site/") && /\.[cm]?[jt]sx?$/.test(path),
      ) &&
      [...(definition.templates?.values() ?? [])].every(
        ({ source, revision }) => source.endsWith(".template.json") && !revision,
      )
        ? snapshot.revision
        : undefined
    const standalone = previewRoute
      ? await Promise.all(
          validated.map((page) =>
            routeOfPage(page) === previewRoute || needsBody(page)
              ? compilePage(page)
              : compiler.describe(page.scope, page, page.file),
          ),
        )
      : assemblies &&
          !definition.values &&
          !hasValueLayers &&
          !definition.site?.context &&
          !resolvePackageInclude
        ? await assemblies.assemble(
            validated,
            compilePage,
            (page, index) => {
              const reads = pageReads[index]!
              const content = page.content
              const composed = reads.includes || (page.meta && Object.hasOwn(page.meta, "template"))
              const usesComponents = !page.file.endsWith(".md") || content !== undefined
              if (
                reads.facts ||
                (definition.configuredSources?.size && sourceBindingKind(page)) ||
                "parts" in page ||
                (composed && !compositionRevision) ||
                (usesComponents && componentsRevision === undefined)
              )
                return undefined
              const sourceRevision =
                candidate?.file === page.file
                  ? digest(candidate.text)
                  : snapshot.files.get(page.file)?.revision
              const readsFacts =
                page.contentDependencies?.length ||
                (content &&
                  (content.blocks.some(
                    (block) =>
                      block.type === "reference" ||
                      block.type === "include" ||
                      block.type === "custom" ||
                      block.type === "slot" ||
                      block.type === "value",
                  ) ||
                    hasValueToken(JSON.stringify(content))))
              const projectionFacts =
                readsFacts && factIndex
                  ? (factsRevision ??= digest(canonicalJson(factIndex.index)))
                  : undefined
              return JSON.stringify([
                style,
                page.routeParameters,
                linkRevision,
                page,
                sourceRevision,
                usesComponents ? componentsRevision : undefined,
                definition.access?.names,
                scoped?.definitions(page),
                projectionFacts,
                composed ? compositionRevision : undefined,
                ...(editorSource ? ["editor-source"] : []),
              ])
            },
            persist,
          )
        : await Promise.all(validated.map((page) => compilePage(page)))
    const documents = [...standalone]
    const authored = new Map(standalone.map((page, index) => [page.key, index]))
    const claimed = new Set<string>()
    for (const [index, output] of outputs.entries())
      for (const page of output) {
        const owner = collections[index]!.generated ? authored.get(page.key) : undefined
        if (owner === undefined || claimed.has(page.key)) documents.push(page)
        else {
          const authoredPage = standalone[owner]!
          const references = [...(authoredPage.references ?? [])]
          const subjectType = collections[index]!.template.contract?.entityType
          for (const entity of page.entities ?? [])
            if (entity.type === subjectType && !references.some((ref) => ref.object === entity.id))
              references.push({ object: entity.id })
          const access = [...(authoredPage.access ?? []), ...(page.access ?? [])]
          const accessOrigins = [
            ...(authoredPage.accessOrigins ?? []),
            ...(page.accessOrigins ?? []),
          ]
          for (const section of page.sections) {
            if (section.access?.length)
              accessOrigins.push({
                rules: section.access,
                resource: {
                  kind: "section",
                  identity: page.identity,
                  route: page.route,
                  section: section.id,
                },
              })
            for (const artifact of section.artifacts)
              if (artifact.access?.length)
                accessOrigins.push({
                  rules: artifact.access,
                  resource: {
                    kind: "block",
                    identity: page.identity,
                    route: page.route,
                    section: section.id,
                    block: artifact.blockId,
                  },
                })
          }
          documents[owner] = {
            ...authoredPage,
            ...(access.length && { access }),
            ...(accessOrigins.length && { accessOrigins }),
            ...(page.dimensionDeclarations && {
              dimensionDeclarations: [
                ...page.dimensionDeclarations,
                ...(authoredPage.dimensionDeclarations ?? []),
              ],
            }),
            ...(page.origin && {
              origin: {
                ...page.origin,
                kind: "authored",
                authored: authoredPage.provenance[0]?.source,
              },
            }),
            ...(page.entities?.length && {
              entities: [...(authoredPage.entities ?? []), ...page.entities],
            }),
            ...(references.length && { references }),
          }
        }
        claimed.add(page.key)
      }
    if (definition.documentViews?.length) {
      const plan = planPublicationAccess(definition, documents, snapshot)
      const visible = [...(plan ? publicPublicationAccess(plan, documents).documents : documents)]
      for (const view of orderDocumentViews(definition.documentViews)) {
        const pages = await withProjectCode(definition, async () =>
          documentViewPages([view], visible, discovery.titles, policy),
        )
        const placed = await Promise.all(pages.map((page) => compilePage(page)))
        visible.push(...placed)
        documents.push(...placed)
      }
    }
    const identities = new Set<string>()
    const routes = new Map<string, Document>()
    for (const document of documents) {
      if (policy.axes)
        for (const [key, value] of Object.entries(document.identity.dimensions)) {
          const values = Object.hasOwn(policy.axes, key) && policy.axes[key]?.values
          if (values && !values.includes(value))
            throw new DocsError("DOCS_PROJECT_INVALID", "Undeclared " + key + " value " + value, {
              document: document.key,
              source: document.provenance[0]?.source,
              field: "dimensions." + key,
            })
        }
      const other = routes.get(document.route.toLowerCase())
      if (identities.has(document.key) || other)
        throw new DocsError(
          "DOCS_DOCUMENT_DUPLICATE",
          `Duplicate identity or route for ${document.route}` +
            (other && other.key !== document.key
              ? `, also used by ${other.provenance[0]?.source ?? other.key}.`
              : "."),
          { source: document.provenance[0]?.source, document: document.key },
        )
      identities.add(document.key)
      routes.set(document.route.toLowerCase(), document)
    }
    checkEditionRoutes(
      documents,
      style,
      generatedDirectories.map((directory) => directory.slice(0, -1)),
    )
    const broken =
      previewRoute || options.checkLinks === false ? undefined : siteLinks(documents)[0]
    if (broken)
      throw new DocsError(
        "DOCS_REFERENCE_UNKNOWN",
        `Unresolved documentation link ${broken.url}.`,
        {
          source: broken.source,
          section: broken.section,
          document: broken.document,
          line: broken.line,
        },
      )
    if (localAssets.paths.size) publishedLocalAssets = new Map(providedAssets)
    const finished = documents.map(finishDocument)
    if (publishedLocalAssets?.size) definition.sourceAssets = publishedLocalAssets
    else definition.sourceAssets = providedAssets
    return discovery.documentOrder(finished)
  }

  /**
   * Compile every page and collection on its own, for editors: a failure stays with its file instead of stopping the
   * site, and site-wide link checks are left to `siteLinks`. A document whose identity or route repeats is a failure.
   */
  async function compileEach() {
    const failures: unknown[] = []
    try {
      return { documents: await compile({ checkLinks: false }), failures }
    } catch (error) {
      failures.push(error)
    }
    const compiled = await Promise.all(
      pages.map(async (page) => {
        try {
          return [await compiler.page(await validatePage(page))]
        } catch (error) {
          failures.push(error)
          return []
        }
      }),
    )
    const documents: Document[] = []
    const seen = new Set<string>()
    for (const document of compiled.flat()) {
      if (seen.has(document.key) || seen.has(document.route.toLowerCase())) {
        failures.push(
          new DocsError(
            "DOCS_DOCUMENT_DUPLICATE",
            `Duplicate identity or route for ${document.route}.`,
            { source: document.provenance[0]?.source, document: document.key },
          ),
        )
        continue
      }
      seen.add(document.key).add(document.route.toLowerCase())
      documents.push(document)
    }
    return { documents, failures }
  }

  function sourceBindingKind(page: PageInput) {
    if (!definition.pageSource || page.git || page.meta?.sourceBinding === null) return undefined
    if (typeof page.meta?.template === "string" && definition.templates?.has(page.meta.template))
      return "data"
    if (page.meta?.sourceBinding !== undefined) return "body"
    if (!page.text?.trim() && !page.content?.blocks.length && !page.parts?.length) return "body"
  }

  /**
   * Compile one discovered page from text that may be unsaved, with the project's compiler, components and
   * link resolution, and nothing else. Frontmatter, projection and component errors throw with their line.
   */
  async function draft(file: string, text: string) {
    const discovered =
      /\.mdx?$/.test(file) &&
      discoveredProjectPages(
        snapshot,
        { file, text },
        isPlainDirectory(definition),
        definition.pageDiscovery,
      ).pages.find((page) => page.file === file)
    if (!discovered)
      throw new DocsError("DOCS_PAGE_INVALID", "Expected a discoverable Markdown or MDX page.", {
        source: file,
      })
    const page = await validatePage(pageInput(discovered), text)
    const reads = markdownDependencies(page.text ?? text, file)
    const composed =
      page.derivedFrom !== undefined ||
      page.dimensionDefinitions ||
      page.contextScope ||
      definition.dimensionDeclarations?.length ||
      Object.values(policy.axes ?? {}).some((axis) => axis.derivation) ||
      /\{\{context[.:]|bind:/.test(text) ||
      page.meta?.template ||
      (definition.configuredSources?.size && sourceBindingKind(page)) ||
      reads.facts ||
      reads.includes
    const document = await drafts.run({ file, text }, async () =>
      composed ? (await compile({ draftPage: page }))[0]! : compiler.page(page),
    )
    return { page, document }
  }

  return {
    binding,
    compile,
    compileEach,
    draft,
    defaultsFor: discovery.defaultsFor,
    discoversPage: (file: string) => discovery.pages.some((page) => page.file === file),
    siteLinks,
    resolveLink,
    authoredAssetSource: localAssets.source,
    namedValues,
    components,
    pages,
    read,
    templateRevision,
    bindingsForFile: (file: string) =>
      Object.values(registry)
        .filter((collection) => collection.templateConfig === file)
        .map((collection) => collection.id),
  }
}
