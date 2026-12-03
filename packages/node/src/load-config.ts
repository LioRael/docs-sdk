import { isComposedView, isPageView, isSourceView, placeSourceViews, viewCollections, viewPage } from "./source-views.js"
import type { SourceReuse } from "./source-cache.js"
import { sourceSession } from "./source-session.js"
import { createRegistry } from "@docs-sdk-dev/core/extensions"
import { defineContext, defineDimensions, type DimensionDefinitions } from "@docs-sdk-dev/reader"
import type { SourceCollection, SourceContext } from "@docs-sdk-dev/core/authoring"
import { DocsError, documentDimensions, routeStyle, urlPolicy, editionPolicy, type createCompiler, type Collection, type ReadSource, type EntityInput, type Template, type Document, type Entry, type ProviderReceipt } from "@docs-sdk-dev/core"
import type { DocsConfig, DocsConfigFactory } from "./config.js"
import { accessRules, validateAccessRules, type AccessRules } from "@docs-sdk-dev/core/access"

type Compilation = ReturnType<typeof createCompiler>
type Options = Parameters<Compilation["collection"]>[2]
export interface DiscoveredEntry {
  dimensionDeclarations?: readonly import("@docs-sdk-dev/reader").DimensionDeclaration[]
  identity: Document["identity"]
  slug?: string
  entities?: Entry<unknown>["entities"]
  compile(compiler: Compilation, options: Options): Promise<Document>
}

/** Opt into dev reuse when the collection depends only on project code, the listed source reads and this revision. */
export function registerCollection<Data>(collection: Collection<Data>, cache?: { revision: string; inputs: readonly string[] }) {
  return {
    ...collection, ...(cache && {cache}),
    async discover(compiler: Compilation, options: Options): Promise<DiscoveredEntry[]> {
      const entries = await collection.load()
      if (!entries.length) await compiler.collection(collection, [], options)
      return entries.map(entry => ({
        dimensionDeclarations: documentDimensions(collection.scope, entry, entry.source ?? collection.source ?? collection.template.source),
        identity: {scope: collection.scope, id: entry.id, dimensions: entry.dimensions ?? {}}, slug: entry.slug, entities: entry.entities,
        async compile(compiler, options) { return (await compiler.collection(collection, [entry], options))[0]! },
      }))
    },
    async compile(compiler: Compilation, options: Options) {
      return compiler.collection(collection, await collection.load(), options)
    },
  }
}
export type ProjectDefinition = Omit<DocsConfig, "collections" | "dimensions"> & {
  dimensionDeclarations?: import("@docs-sdk-dev/reader").DimensionDeclaration[]
  dimensions?: readonly string[]
  registry?: ReturnType<typeof createRegistry<readonly import("@docs-sdk-dev/core/extensions").Extension[]>>
  federation?: Awaited<ReturnType<typeof import("./federation.js").discoverFederation>>
  templates?: ReadonlyMap<string, Template<any>>
  pageViews?: readonly import("./config.js").PageView[]
  prepareSources?(read: ReadSource, entities: readonly EntityInput[], files: readonly string[], inspect?: boolean, reuse?: SourceReuse, extraction?: import("@docs-sdk-dev/core").ExtractionSession, readModule?: SourceContext["readMetadataModule"]): Promise<{ examples: import("@docs-sdk-dev/core").DefinedExample[]; pages: import("@docs-sdk-dev/core").PageInput[]; entities: EntityInput[]; privateFacts: EntityInput[]; assets?: ReadonlyMap<string, Uint8Array>; assetAccess?: ReadonlyMap<string, AccessRules>; navigationViews?: NonNullable<NonNullable<DocsConfig["site"]>["navigation"]>["views"] }>
  sourceReceipts?(): readonly import("./source-session.js").SourceLoadReceipt[]
  privateFacts?: readonly EntityInput[]
  providerReceipts?: readonly ProviderReceipt[]
  providerAssets?: ReadonlyMap<string, Uint8Array>
  inheritedAssetAccess?: ReadonlyMap<string, AccessRules>
  collections: (read: ReadSource, entities: readonly EntityInput[], files?: readonly string[]) => Record<string, {
    id: string; generated?: boolean; discover?: (compiler: Compilation, options: Options) => Promise<DiscoveredEntry[]>; cache?: { revision: string; inputs: readonly string[] }; templateConfig?: string; templateOperations?: readonly "section.move"[]; template: Pick<Template<never>, "id" | "source" | "revision" | "contract" | "jsonSchema"> & {
      sections: readonly Pick<Template<never>["sections"][number], "id" | "title" | "required">[]
    };
    compile: (compiler: Compilation, options: Options) => Promise<Document[]>;
  }>;
}

type ConfiguredProject = Omit<ProjectDefinition, "providerReceipts" | "providerAssets">
export type ProjectFactory = (inputs: { environment: Readonly<Record<string, string | null | undefined>> }) =>
  ConfiguredProject | Promise<ConfiguredProject>

export function discoverConfig(files: ReadonlyMap<string, unknown>) {
  const entry = files.has("docs.config.ts") ? "docs.config.ts"
    : files.has("content/project.ts") ? "content/project.ts" : undefined
  const extensions = entry === "content/project.ts" ? [] : [...files.keys()].filter(path =>
    /^content\/(collections\/[^/]+\.collection|providers\/[^/]+\.provider|templates\/[^/]+\.template|sources\/[^/]+\.source|views\/[^/]+\.view)\.ts$/.test(path)
    || /^content\/templates\/[^/]+\.template\.json$/.test(path))
  return { entry, extensions, legacy: entry === "content/project.ts" }
}

export function configMigration(files: ReadonlyMap<string, unknown>) {
  if (!discoverConfig(files).legacy) return undefined
  return { code: "DOCS_LEGACY_CONFIG", severity: "info", source: "content/project.ts",
    message: "Named exports remain supported. To migrate, default-export defineConfig() from docs.config.ts and return collections directly." }
}

export async function loadConfig(exported: DocsConfig | DocsConfigFactory, entry: string | undefined, extensions: string[],
  importFile: (path: string) => Promise<{ default: any }>, environment: Parameters<DocsConfigFactory>[0]["environment"],
  readDeclaration?: SourceContext["readDeclaration"]): Promise<ProjectDefinition> {
  const declaration = typeof exported === "function" ? await exported({ environment }) : exported
  let config: DocsConfig = isSourceView(declaration) || isComposedView(declaration) || isPageView(declaration) ? { views: [declaration] } : declaration
  if (!config || typeof config !== "object" || Array.isArray(config))
    throw new DocsError("DOCS_PROJECT_INVALID", "Export a configuration object as the default export.", { source: entry })
  if (config.context) {
    if (config.site?.context) throw new DocsError("DOCS_CONTEXT_INVALID", "Specify the project context once.", { source: entry })
    const { keys, grants, preferences } = config.context
    for (const id of Object.keys(preferences)) if (config.preferences && Object.hasOwn(config.preferences, id))
      throw new DocsError("DOCS_CONTEXT_INVALID", "Duplicate project reading preference.", { field: id })
    config = { ...config, site: { ...config.site, context: { keys, grants } }, preferences: { ...preferences, ...config.preferences } }
  }
  if (config.preferences !== undefined) defineContext(config.preferences)
  const bundles = [...config.presets ?? [], ...config.extensions ?? []]
  const registry = bundles.length ? createRegistry({ extensions: bundles }) : undefined
  const extensionList = registry?.ordered ?? []
  const { dimensions, editions } = config
  const declarations = dimensions !== undefined && !Array.isArray(dimensions) ? defineDimensions(dimensions as DimensionDefinitions) : undefined
  const dimensionDeclarations: import("@docs-sdk-dev/reader").DimensionDeclaration[] = []
  const source = entry ?? "docs.config.ts"
  for (const [field, rule] of [["site.access", config.site?.access], ["publication.access", config.publication?.access]] as const)
    validateAccessRules(accessRules(rule, field), config.access, field)
  const navigationNodes = new Set<import("@docs-sdk-dev/core").NavigationDefinition>()
  function checkNavigationAccess(nodes: readonly import("@docs-sdk-dev/core").NavigationDefinition[]) {
    for (const node of nodes) {
      if (!node || typeof node !== "object" || navigationNodes.has(node)) continue
      navigationNodes.add(node)
      if ("access" in node && node.access !== undefined)
        throw new DocsError("DOCS_ACCESS_UNSUPPORTED", "Apply access to the document or collection represented by this navigation item.", { source, field: "site.navigation" })
      if (node.kind === "group" && Array.isArray(node.children)) checkNavigationAccess(node.children)
    }
  }
  for (const view of Object.values(config.site?.navigation?.views ?? {})) if (Array.isArray(view)) checkNavigationAccess(view)
  if (config.scopes !== undefined && (!config.scopes || typeof config.scopes !== "object" || Array.isArray(config.scopes)))
    throw new DocsError("DOCS_PROJECT_INVALID", "scopes maps semantic identities to dimension definitions.", {source, field: "scopes"})
  if (declarations) dimensionDeclarations.push({owner: {kind: "project"}, definitions: declarations, source})
  for (const [scope, settings] of Object.entries(config.scopes ?? {})) {
    if (!scope.split("/").every(part => /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(part)) || !settings?.dimensions)
      throw new DocsError("DOCS_PROJECT_INVALID", "Expected a semantic scope with dimension definitions.", {source, field: "scopes." + scope})
    if ("access" in settings && settings.access !== undefined)
      throw new DocsError("DOCS_ACCESS_UNSUPPORTED", "Apply access to a collection to protect its documents.", { source, field: "scopes." + scope })
    dimensionDeclarations.push({owner: {kind: "scope", scope}, definitions: defineDimensions(settings.dimensions), source})
  }
  const axes: Record<string, import("@docs-sdk-dev/reader").Dimension> = Object.create(null)
  const choices: Record<string, import("@docs-sdk-dev/reader").ReadingPreferences[string]> = Object.create(null)
  for (const [name, { kind, ...axis }] of Object.entries(declarations ?? {})) {
    if (kind === "preference") {
      if (config.preferences && Object.hasOwn(config.preferences, name))
        throw new DocsError("DOCS_PROJECT_INVALID", "Declare this reading preference once.", { field: "dimensions." + name })
      choices[name] = { ...axis, values: axis.values! }
    } else axes[name] = axis
  }
  const preferences = Object.keys(choices).length || registry && Object.keys(registry.dimensions).length
    ? defineContext({ ...registry?.dimensions, ...config.preferences, ...choices }) : config.preferences
  if (registry) for (const name of Object.keys({ ...config.preferences, ...choices }))
    if (Object.hasOwn(registry.dimensions, name)) throw new DocsError("DOCS_EXTENSION_CONFLICT", `Conflicting project dimension ${name}.`, { source: entry })
  const declared = [...new Set([...extensionList.flatMap(item => item.sources ?? []), ...config.sources ?? []])]
  const sources = declared.filter(source => typeof source === "function")
  const providers: NonNullable<DocsConfig["providers"]>[number][] = []
  const collections: (Collection<any> | SourceCollection<any>)[] = []
  const templates = byId(extensionList.flatMap(e => e.templates ?? []), "template")
  const views = (config.views ?? []).filter((view): view is import("./config.js").SourceView => "from" in view)
  const viewSources = new Map(views.map(view => [view, entry ?? "docs.config.ts"]))
  const composed = (config.views ?? []).filter(isComposedView).map(view => viewPage(view, entry ?? "docs.config.ts"))
  const pageViews = (config.views ?? []).filter(isPageView)
  for (const path of extensions) {
    const value = (await importFile(path)).default
    if (path.startsWith("content/views/")) {
      if (isComposedView(value)) { composed.push(viewPage(value, path)); continue }
      if (isPageView(value)) { pageViews.push(value); continue }
      if (!isSourceView(value)) throw new DocsError("DOCS_PROJECT_INVALID", "Expected a source-backed, composed or native page view.", { source: path })
      views.push(value)
      viewSources.set(value,path)
      continue
    }
    if (path.startsWith("content/sources/")) {
      if (value?.id && typeof value.collect === "function") { providers.push(value); continue }
      if (typeof value !== "function" || !value.sourceId) throw new DocsError("DOCS_SOURCE_INVALID", "Default-export a named source instance.", { source: path })
      if (!sources.includes(value)) sources.push(value)
      continue
    }
    if (path.startsWith("content/templates/")) {
      if (!value?.id || !Array.isArray(value.sections) || templates.has(value.id))
        throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Expected a template with a distinct ID and sections.", { source: path })
      templates.set(value.id, { source: path, ...value })
      continue
    }
    const provider = path.startsWith("content/providers/")
    if (!value?.id || (provider ? typeof value.collect !== "function" : typeof value.load !== "function" && typeof value.from !== "function" && !Array.isArray(value.from)))
      throw new DocsError("DOCS_PROJECT_INVALID", "Expected a default export defining this extension.", { source: path })
    if (provider) providers.push(value)
    else collections.push("from" in value ? { source: path, ...value } : value)
  }
  function byId<T extends { id: string }>(values: readonly T[], kind: string) {
    const result = new Map<string, T>()
    for (const value of values) {
      if (result.has(value.id)) throw new DocsError("DOCS_PROJECT_INVALID", `Duplicate ${kind} ${value.id}.`, { source: entry })
      result.set(value.id, value)
    }
    return result
  }
  // Explicit project declarations replace preset recommendations. Distinct recommendations still conflict.
  const namedQueries = byId(views, "view")
  for (const view of views) if ("access" in view && view.access !== undefined)
    throw new DocsError("DOCS_ACCESS_UNSUPPORTED", "Apply access to the source collection used by this view.", { source: viewSources.get(view) })
  const placed = new Set<string>()
  for (const page of composed) {
    const edition = JSON.stringify([page.scope, page.id, Object.entries(page.dimensions ?? {}).sort()])
    if (placed.has(edition) || page.scope === "views" && namedQueries.has(page.id)) throw new DocsError("DOCS_PROJECT_INVALID", "Duplicate view " + page.id, {source:page.file})
    placed.add(edition)
  }
  for (const view of views) if (config.site?.navigation?.views && Object.hasOwn(config.site.navigation.views, view.id))
    throw new DocsError("DOCS_PROJECT_INVALID", "Duplicate navigation view " + view.id, { source: entry })
  const presets = new Set(config.presets ?? [])
  function configuredItems<T extends { id: string }>(get: (extension: typeof extensionList[number]) => readonly T[], explicit: readonly T[], kind: string) {
    byId(explicit, kind)
    const configured = byId([...new Set([...extensionList.filter(e => !presets.has(e)).flatMap(get), ...explicit])], kind)
    const defaults = byId(extensionList.filter(e => presets.has(e)).flatMap(get).filter(item => !configured.has(item.id)), kind)
    return new Map([...defaults, ...configured])
  }
  const qualified = (value: { source: string; id: string }) => JSON.stringify([value.source, value.id])
  const replacements = new Map<string, Template<any>>()
  for (const rule of config.templateReplacements ?? []) {
    const next = templates.get(rule.use)
    const key = qualified(rule)
    if (!next || !rule.source || !rule.id || replacements.has(key))
      throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Expected a distinct qualified template and a discovered replacement: " + key, { source: entry })
    replacements.set(key, next)
  }
  function effectiveTemplate(template: Template<any>) {
    const path = new Set<string>()
    let key = qualified(template)
    while (replacements.has(key)) {
      if (path.has(key)) throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Template replacement cycle at " + key, { source: entry })
      path.add(key)
      if (template.sections.some(section => section.access !== undefined || section.inheritedAccess?.length))
        throw new DocsError("DOCS_ACCESS_UNSUPPORTED", "Replace restricted template sections through template inheritance to retain their access rules.", { source: template.source })
      template = replacements.get(key)!
      key = qualified(template)
    }
    return template
  }
  const authoredTemplates = replacements.size ? new Map(Array.from(templates, ([id, template]) => [id, effectiveTemplate(template)])) : templates
  const discoveredProviders = byId(providers, "provider")
  const explicitProviders = configuredItems(e => [...e.providers ?? [], ...(e.sources ?? []).filter(source => typeof source !== "function")], [...new Set([...config.providers ?? [], ...(config.sources ?? []).filter(source => typeof source !== "function")])], "provider")
  const discoveredCollections = byId(collections, "collection")
  const contractRules = [...extensionList.flatMap(e => e.contracts ?? []), ...config.contractRules ?? []]
  byId(contractRules, "contract")
  const policy = Object.keys(axes).length ? { ...editions, axes,
    defaultLocale: axes.locale?.default ?? editions?.defaultLocale,
    defaultVersion: axes.version?.default ?? editions?.defaultVersion,
    locales: axes.locale?.values ?? editions?.locales,
  } : editions
  const groups = (read: ReadSource, entities: readonly EntityInput[]) => {
    const configured = typeof config.collections === "function" ? config.collections(read, entities) : config.collections
    const groups = new Map([...discoveredCollections, ...configuredItems(e => e.collections ?? [], configured ?? [], "collection")])
    for (const { from } of views) if (typeof from !== "function" && from.template && !groups.has(from.id)) groups.set(from.id, from)
    for (const collection of groups.values()) validateAccessRules(accessRules(collection.access, collection.source ?? collection.id), config.access, collection.source ?? collection.id)
    return groups
  }
  let prepared: { session: ReturnType<typeof sourceSession>; groups: ReturnType<typeof groups> } | undefined
  return { ...config, ...(dimensionDeclarations.length && {dimensionDeclarations}), ...(pageViews.length && { pageViews }), pages: [...config.pages ?? [], ...composed], dimensions: declarations ? (Object.keys(axes).length ? Object.keys(axes) : undefined) : dimensions as readonly string[] | undefined, editions: policy, preferences,
    ...(registry && { registry, components: [...registry.components, ...config.components ?? []], contractRules }),
    templates: authoredTemplates, providers: [...explicitProviders.values(), ...[...discoveredProviders.values()].filter(p => !explicitProviders.has(p.id))],
    sourceReceipts: () => prepared?.session.receipts ?? [],
    async prepareSources(read, entities, files, inspect, reuse, extraction, readModule) {
      const effective = groups(read, entities)
      const inputs = [...effective.values()].filter((item): item is SourceCollection<any> => "from" in item)
      const direct = [...effective.values()].filter((item): item is SourceCollection<any> => "from" in item && !item.template)
      const names = new Set<string>()
      const independent = sources.map(from => {
        if (!from.sourceId || names.has(from.sourceId)) throw new DocsError("DOCS_SOURCE_CONFLICT", "An independent source needs a distinct sourceId.", { source: from.sourceId })
        names.add(from.sourceId)
        return { id: from.sourceId, from }
      })
      const placements = viewCollections(views, inputs)
      const viewParents = views.flatMap(view => typeof view.from === "function" || view.from.access === undefined ? [] : [view.from])
      for (const collection of viewParents) validateAccessRules(accessRules(collection.access, collection.source ?? collection.id), config.access, collection.source ?? collection.id)
      const session = sourceSession(read, files, readDeclaration, [...new Set([...inputs, ...viewParents]), ...independent,
        ...placements.map(placement => {
          const { access, ...configuration } = placement
          return access === undefined ? placement : configuration
        })], inspect, reuse, extraction, readModule)
      const privateFacts = independent.length ? (await session.collect(independent, false, record => !record.document)).entities : []
      prepared = { session, groups: effective }
      const collected = await session.collect(direct)
      const standalone = await session.collect(independent, false, record => !!record.document)
      const templatedAssets = await session.collect(inputs.filter(collection => collection.template), false, record => !!record.assets?.length)
      const navigationViews = await placeSourceViews(session, views, placements, collected, standalone, viewSources,
        routeStyle(declarations ? Object.keys(axes) : dimensions as readonly string[] | undefined, urlPolicy(config.urls, editionPolicy(policy)), editionPolicy(policy)))
      const examples = new Map<string, import("@docs-sdk-dev/core").DefinedExample>()
      for (const collection of [...inputs, ...independent, ...placements]) {
        const members = typeof collection.from === "function" ? [collection.from] : collection.from
        if (!members.some(source => "exampleSource" in source && source.exampleSource)) continue
        for (const record of await session.select(collection)) if (record.example)
          examples.set(JSON.stringify(record.example), record.example)
      }
      for (const [path, bytes] of templatedAssets.assets) {
        const prior = collected.assets.get(path)
        if (prior && !Buffer.from(prior).equals(bytes)) throw new DocsError("DOCS_SOURCE_ASSET", "Conflicting source asset " + path, { source: path })
        collected.assets.set(path, bytes)
      }
      for (const [path, rules] of templatedAssets.assetAccess)
        collected.assetAccess.set(path, [...collected.assetAccess.get(path) ?? [], ...rules])
      return { ...collected, privateFacts, navigationViews, examples: [...examples.values()] }
    },
    collections(read, entities, files = []) {
      const effective = prepared?.groups ?? groups(read, entities)
      const session = prepared?.session ?? sourceSession(read, files, readDeclaration, [...effective.values()].filter((item): item is SourceCollection<any> => "from" in item))
      const registry: ReturnType<ProjectDefinition["collections"]> = Object.create(null)
      if (replacements.size) {
        const known = new Set([...templates.values(), ...[...effective.values()].flatMap(collection => collection.template ? [collection.template] : [])].map(qualified))
        for (const key of replacements.keys()) if (!known.has(key))
          throw new DocsError("DOCS_TEMPLATE_UNKNOWN", "No template matches the configured replacement " + key, { source: entry })
      }
      for (const [id, original] of effective) {
        if (!original.template) continue
        const template = replacements.size ? effectiveTemplate(original.template) : original.template
        const collection = { ...original, template }
        const generated = "from" in collection
        const scope = collection.scope ?? id
        const bound = "from" in collection ? { ...collection, scope, load: () => session.select(collection) } : collection
        registry[id] = { ...registerCollection(bound), generated }
      }
      return registry
    },
  }
}
