import { posix } from "node:path"
import type { ReadRouteSource } from "./route-parameters.js"
import {
  discover as exampleDiscovery,
  examples as discoverExamples,
  isConventionExample,
} from "@docs-sdk-dev/core/sources"
import { colocatedExamplePath } from "./project-discovery.js"
import { isDocumentCollection, isDocumentView, type LocatedDocumentView } from "./document-views.js"
import { isJsonValue, record } from "@docs-sdk-dev/reader/content-schema"
import { isSource } from "@docs-sdk-dev/core/sources"
import { localeDimension, resolveContext, type Context } from "@docs-sdk-dev/reader"
import { isSourceView, placeSourceViews, viewCollections } from "./source-views.js"
import type { SourceReuse } from "./source-cache.js"
import { sourceSession } from "./source-session.js"
import {
  createRegistry,
  extensionIdentity,
  type Extension,
  type SiteThemeLayer,
} from "@docs-sdk-dev/core/extensions"
import {
  discoverProjectResources,
  type ProjectResourceDiscovery,
} from "@docs-sdk-dev/core/resources"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import {
  indexResources,
  loadProjectResources,
  type Located,
  type ResourceCandidate,
} from "./project-resources.js"
import type {
  Connection,
  ProjectViewDefinition,
  SourceViewDefinition,
  SourceCollectionDefinition,
} from "@docs-sdk-dev/core/authoring"
import {
  defineDimensions,
  outlineViews,
  validateOutlineSetting,
  validPersistencePolicy,
  validPersistenceId,
  type OutlineSetting,
  type OutlineView,
} from "@docs-sdk-dev/reader"
import type { SourceCollection } from "@docs-sdk-dev/core/authoring"
import type { SourceContext, SourceInstance, SourceRecord } from "@docs-sdk-dev/core/sources"
import {
  DocsError,
  isSourceAssetPath,
  resolveTemplateDefinition,
  isPackageModuleSpecifier,
  documentDimensions,
  routeStyle,
  urlPolicy,
  editionPolicy,
  type createCompiler,
  type DerivedDimensionValues,
  type Collection,
  type ReadSource,
  type EntityInput,
  type Template,
  type TemplateDefinition,
  type Document,
  type PageInput,
  type Content,
  type Provenance,
  type Entry,
  type AuthorDimensionDefinitions,
} from "@docs-sdk-dev/core"
import type { DocsConfig, DocsConfigFactory } from "./config.js"
import { digest } from "./digest.js"
import { resolveDimensionValues } from "./dimension-values.js"
import { accessRules, validateAccessRules, type AccessRules } from "@docs-sdk-dev/core/access"
import { metadataDefinition, type MetadataLayer } from "@docs-sdk-dev/core"
import { projectMetadataLayer } from "./metadata-inputs.js"

type Compilation = ReturnType<typeof createCompiler>
type Options = Parameters<Compilation["collection"]>[2]
export interface DiscoveredEntry {
  describe?(): Document
  dimensionDeclarations?: readonly import("@docs-sdk-dev/reader").DimensionDeclaration[]
  identity: Document["identity"]
  slug?: string
  when?: Document["when"]
  availability?: Document["availability"]
  entities?: Entry<unknown>["entities"]
  compile(compiler: Compilation, options: Options): Promise<Document>
}

function prepareCollection<Data>(
  collection: Collection<Data>,
  select: () => Promise<readonly Entry<Data>[]>,
  cache?: { revision: string; inputs: readonly string[] },
) {
  let prepared: ReturnType<typeof select> | undefined
  const entries = () => (prepared ??= select())
  return {
    ...collection,
    cache,
    async discover(compiler: Compilation, options: Options): Promise<DiscoveredEntry[]> {
      const records = (await entries()).filter((entry) =>
        compiler.includeEntry(entry, collection.source),
      )
      if (!records.length) await compiler.collection(collection, [], options)
      return records.map((entry) => {
        const resolved = compiler.entryDefaults(collection.scope, entry)
        return {
          describe: () => ({
            ...compiler.describe(
              collection.scope,
              resolved,
              resolved.source ?? collection.source ?? collection.template.source,
            ),
            binding: collection.id,
            mode: "template" as const,
            template: { id: collection.template.id, revision: options.definitionRevision },
          }),
          dimensionDeclarations: documentDimensions(
            collection.scope,
            resolved,
            resolved.source ?? collection.source ?? collection.template.source,
          ),
          identity: {
            scope: collection.scope,
            id: resolved.id,
            dimensions: resolved.dimensions ?? {},
          },
          slug: resolved.slug,
          when: resolved.when,
          availability: resolved.availability,
          entities: resolved.entities,
          async compile(compiler, options) {
            return (await compiler.collection(collection, [entry], options))[0]!
          },
        }
      })
    },
    async compile(compiler: Compilation, options: Options) {
      return compiler.collection(collection, await entries(), options)
    },
  }
}
export interface ProjectResourceOrigin {
  kind:
    | "template"
    | "source"
    | "connection"
    | "collection"
    | "view"
    | "component"
    | "context"
    | "extension"
    | "outline"
    | "navigation"
    | "value"
  id: string
  file: string
  extension?: string
  restricted?: boolean
  values?: readonly (string | number | boolean | null)[]
}

export type ProjectDefinition = Omit<
  DocsConfig,
  "collections" | "dimensions" | "templates" | "connections" | "outlines" | "site"
> & {
  site?: Omit<NonNullable<DocsConfig["site"]>, "outline" | "navigation"> & {
    outline?: OutlineView
    navigation?: NonNullable<NonNullable<DocsConfig["site"]>["navigation"]> & {
      viewSources?: Readonly<Record<string, string>>
      folderViews?: ReturnType<
        typeof import("@docs-sdk-dev/core").discoverPages
      >["folderNavigation"]
    }
  }
  outlineViews?: Readonly<Record<string, OutlineView>>
  documentViews?: readonly LocatedDocumentView[]
  persistenceModules?: readonly string[]
  siteThemes?: readonly SiteThemeLayer[]
  outlineDefault?: string
  metadataLayers?: readonly MetadataLayer[]
  valueLayers?: Awaited<ReturnType<typeof loadProjectResources>>["values"]
  connections?: ReadonlyMap<string, Connection>
  resourceOrigins?(): readonly ProjectResourceOrigin[]
  extensionActivations?: ReadonlyMap<string, "activation-file" | "project-declaration">
  componentSources?: ReadonlyMap<string, string>
  dimensionDeclarations?: import("@docs-sdk-dev/reader").DimensionDeclaration[]
  dimensions?: readonly string[]
  derivedDimensionSources?: Readonly<Record<string, DerivedDimensionValues>>
  registry?: ReturnType<
    typeof createRegistry<readonly import("@docs-sdk-dev/core/extensions").Extension[]>
  >
  federation?: Awaited<ReturnType<typeof import("./federation.js").discoverFederation>>
  templates?: ReadonlyMap<string, Template<any>>
  templateLayers?: readonly { id: string; file: string; directory: boolean }[]
  navigationLayers?: readonly { id: string; file: string; directory: boolean }[]
  prepareSources?(
    read: ReadSource,
    files: readonly string[],
    inspect?: boolean,
    reuse?: SourceReuse,
    extraction?: import("@docs-sdk-dev/core").ExtractionSession,
    readModule?: SourceContext["readMetadataModule"],
    snapshotRevisionWith?: SourceContext["snapshotRevisionWith"],
    generation?: SourceContext["generation"],
    prepareRoutes?: (read: ReadRouteSource) => Promise<void>,
    includeDrafts?: boolean,
  ): Promise<{
    examples: import("@docs-sdk-dev/core").DefinedExample[]
    pages: import("@docs-sdk-dev/core").PageInput[]
    entities: EntityInput[]
    privateFacts: EntityInput[]
    relations: import("@docs-sdk-dev/core").RelationContribution[]
    published: readonly import("@docs-sdk-dev/core/sources").SourceReceipt[]
    assets?: ReadonlyMap<string, Uint8Array>
    assetAccess?: ReadonlyMap<string, AccessRules>
    navigationViews?: NonNullable<NonNullable<DocsConfig["site"]>["navigation"]>["views"]
  }>
  pageSource?(
    page: PageInput,
    kind: "data" | "body",
  ): Promise<
    | {
        axes: ReadonlySet<string>
        select(context: Context): {
          binding: NonNullable<Document["sourceBinding"]>
          data?: Readonly<Record<string, unknown>>
          body?: Content
          provenance: readonly Provenance[]
          access: AccessRules
        }
      }
    | undefined
  >
  configuredSources?: ReadonlyMap<string, SourceInstance<any>>
  publishedSources?: readonly import("@docs-sdk-dev/core/sources").SourceReceipt[]
  sourceReceipts?(): readonly import("@docs-sdk-dev/core/sources").SourceReceipt[]
  /** Every loaded Source that reported diagnostics, including Sources read only by collections. */
  sourceDiagnostics?(): readonly import("@docs-sdk-dev/core/sources").SourceReceipt[]
  privateFacts?: readonly EntityInput[]
  sourceAssets?: ReadonlyMap<string, Uint8Array>
  inheritedAssetAccess?: ReadonlyMap<string, AccessRules>
  themeLabelSources?: readonly import("@docs-sdk-dev/web/internal/theme-labels").ThemeLabelSource[]
  collections: () => Record<
    string,
    {
      id: string
      generated?: boolean
      discover?: (compiler: Compilation, options: Options) => Promise<DiscoveredEntry[]>
      cache?: { revision: string; inputs: readonly string[] }
      templateConfig?: string
      templateOperations?: readonly "section.move"[]
      template: Pick<Template<unknown>, "id" | "source" | "revision" | "contract" | "schema"> & {
        sections: readonly Pick<
          Template<never>["sections"][number],
          "id" | "title" | "required" | "when"
        >[]
      }
      compile: (compiler: Compilation, options: Options) => Promise<Document[]>
    }
  >
}

export function discoverConfig(files: ReadonlyMap<string, unknown>) {
  return {
    entry: files.has("docs.config.ts") ? "docs.config.ts" : undefined,
    extensions: discoverProjectResources(
      [...files].flatMap(([path, file]) =>
        file && typeof file === "object" && "git" in file && file.git ? [] : [path],
      ),
    ),
  }
}

export function resolveOutlineSetting(
  setting: OutlineSetting | undefined,
  views: Readonly<Record<string, OutlineView>> | undefined,
  source: string,
) {
  if (setting === undefined) return undefined
  if (!validateOutlineSetting(setting))
    throw new DocsError("DOCS_OUTLINE_INVALID", "Expected an outline name or policy.", {
      source,
      field: "outline",
    })
  if (typeof setting !== "string") return setting
  if (views && Object.hasOwn(views, setting)) return views[setting]
  if (setting === "compact" || setting === "full") return outlineViews[setting]
  throw new DocsError("DOCS_OUTLINE_UNKNOWN", "Unknown outline view " + setting + ".", {
    source,
    field: "outline",
  })
}

export async function loadConfig(
  exported: DocsConfig | DocsConfigFactory,
  entry: string | undefined,
  extensions: readonly (ResourceCandidate | string)[],
  importFile: (path: string) => Promise<{ default: unknown }>,
  environment: Parameters<DocsConfigFactory>[0]["environment"],
  readDeclaration?: SourceContext["readDeclaration"],
  discover?: (options: ProjectResourceDiscovery) => ResourceCandidate[],
  sdkVersion?: () => Promise<string>,
): Promise<ProjectDefinition> {
  const declaration = typeof exported === "function" ? await exported({ environment }) : exported
  let config: DocsConfig =
    isSourceView(declaration) || isDocumentView(declaration)
      ? { views: [declaration] }
      : declaration
  if (!config || typeof config !== "object" || Array.isArray(config))
    throw new DocsError(
      "DOCS_PROJECT_INVALID",
      "Export a configuration object as the default export.",
      { source: entry },
    )
  const source = entry ?? "docs.config.ts"
  const local = await loadProjectResources(
    config.resourceDiscovery && discover ? discover(config.resourceDiscovery) : extensions,
    importFile,
  )
  const origins = new Map<Extension, string>(
    local.extensions.map(({ value, file }) => [value, file]),
  )
  const activations = (config.extensions ?? []).map((item) =>
    "extension" in item ? item : { extension: item, mode: "normal" as const },
  )
  const defaults = new Set<Extension>()
  for (const { extension, mode } of activations) {
    if (mode !== "normal" && mode !== "defaults")
      throw new DocsError(
        "DOCS_EXTENSION_LOAD",
        "Expected the normal or defaults activation mode.",
        {
          source,
          field: "extensions",
        },
      )
    if (!origins.has(extension)) origins.set(extension, source)
    if (mode === "defaults") defaults.add(extension)
  }
  const bundles = [
    ...activations.map(({ extension }) => extension),
    ...local.extensions.map(({ value }) => value),
  ]
  const registry = bundles.length
    ? createRegistry({ extensions: bundles, origins, sdkVersion: await sdkVersion?.() })
    : undefined
  const extensionList = registry?.ordered ?? []
  const activationFiles = new Set(local.extensions.map(({ value }) => value))
  const extensionActivations = new Map(
    bundles.map(
      (extension) =>
        [
          extensionIdentity(extension),
          activationFiles.has(extension) ? "activation-file" : "project-declaration",
        ] as const,
    ),
  )
  const locate = <T>(values: readonly T[] = [], file = source): Located<T>[] =>
    values.map((value) => ({ value, file }))
  const contributions = <T>(
    get: (extension: Extension) => readonly T[] | undefined,
  ): Located<T>[] =>
    extensionList.flatMap((extension) =>
      locate(get(extension), registry!.origins.get(extension) ?? source),
    )
  const siteThemes = [
    ...indexResources(
      "Site theme layer",
      contributions((extension) => extension.siteThemes),
      ({ value }) => value.id,
    ).values(),
  ].map(({ value, file }) => {
    const validModule = (path: string) =>
      isSourceAssetPath(path) && /\.(?:[jt]sx?|[cm][jt]s)$/.test(path)
    if (
      !(value.package === true
        ? isPackageModuleSpecifier(value.server)
        : validModule(value.server)) ||
      (value.factory?.options !== undefined && !isJsonValue(value.factory.options)) ||
      (value.client !== undefined && !validModule(value.client)) ||
      (value.clientStyles !== undefined &&
        (!value.client || value.clientStyles !== "self-contained")) ||
      (value.export !== undefined && !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(value.export))
    )
      throw new DocsError(
        "DOCS_SITE_INVALID",
        "Declare a captured Site theme module and optional export or client entry.",
        { source: file },
      )
    return value
  })
  const persistenceModules = [
    ...new Set(
      contributions((extension) => extension.persistenceModules).map(({ value, file }) => {
        if (
          typeof value !== "string" ||
          (!isPackageModuleSpecifier(value) &&
            !/^\.\/(?:[a-z0-9_-][a-z0-9._-]*\/)*[a-z0-9_-][a-z0-9._-]*$/i.test(value))
        )
          throw new DocsError(
            "DOCS_EXTENSION_CONFLICT",
            "Use a project-relative path or a package module for persistence.",
            {
              source: file,
              field: "persistenceModules",
            },
          )
        return value
      }),
    ),
  ]
  const persistenceId = config.site?.persistenceId
  if (persistenceId !== undefined && !validPersistenceId(persistenceId))
    throw new DocsError("DOCS_SITE_INVALID", "Use a stable project ID of up to 128 characters.", {
      source,
      field: "site.persistenceId",
    })
  const outlineEntries = indexResources(
    "outline view",
    [
      ...locate(config.outlines),
      ...contributions((extension) => extension.outlines),
      ...local.outlines,
    ],
    ({ value, id }) => value.id ?? id,
  )
  for (const [id, { value, file }] of outlineEntries) {
    const { id: _id, ...view } = value
    if (
      Object.hasOwn(outlineViews, id) ||
      !validateOutlineSetting(id) ||
      !validateOutlineSetting(view)
    )
      throw new DocsError(
        "DOCS_OUTLINE_INVALID",
        "Use a distinct outline ID and a serializable view policy.",
        { source: file, field: id },
      )
  }
  const namedOutlines = Object.fromEntries(
    [...outlineEntries].map(
      ([
        id,
        {
          value: { id: _id, ...view },
        },
      ]) => [id, view],
    ),
  )
  const siteOutline = resolveOutlineSetting(config.site?.outline, namedOutlines, source)
  const metadataDefaults = contributions((extension) => extension.metadata)
  const metadataByDefinition = new Map(
    [...metadataDefaults, ...locate(config.metadata), ...local.metadata].map((item) => [
      item.value,
      item,
    ]),
  )
  const extensionMetadata = new Set(metadataDefaults.map(({ value }) => value))
  const metadataLayers = [...metadataByDefinition.values()].map((item) =>
    projectMetadataLayer(
      metadataDefinition(item.value, item.file),
      item.file,
      "directory" in item ? { id: item.id ?? "", directory: item.directory === true } : undefined,
      extensionMetadata.has(item.value) && !("directory" in item) ? -1 : 0,
    ),
  )
  function ogDefinitions<T extends { id: string; source?: string; revision?: string }>(
    kind: string,
    entries: readonly Located<T>[],
  ) {
    return [...indexResources(kind, entries, ({ value }) => value.id).values()].map(
      ({ value, file }) => ({ ...value, source: value.source ?? file }),
    )
  }
  const ogTemplates = ogDefinitions("OG template", [
    ...local.ogTemplates,
    ...contributions((extension) => extension.ogTemplates),
    ...locate(config.ogTemplates),
  ])
  const ogRenderers = ogDefinitions("OG renderer", [
    ...local.ogRenderers,
    ...contributions((extension) => extension.ogRenderers),
    ...locate(config.ogRenderers),
  ])
  const contexts = [
    ...new Map(
      [
        ...locate(config.context ? [config.context] : []),
        ...contributions((extension) => extension.contexts),
        ...local.contexts,
      ].map((item) => [item.value, item]),
    ).values(),
  ]
  for (const key of config.site?.context?.keys ?? [])
    if (key.persistence !== undefined && !validPersistencePolicy(key.persistence, true))
      throw new DocsError(
        "DOCS_CONTEXT_INVALID",
        "Expected a portable published persistence policy.",
        {
          source,
          field: key.id,
        },
      )
  if (contexts.length) {
    const existing = config.site?.context ? locate([config.site.context]) : []
    const contextParts: readonly Located<
      Pick<PublishedContext, "keys" | "grants" | "dimensionBindings">
    >[] = [...contexts, ...existing]
    const keys = indexResources(
      "context key",
      contextParts.flatMap(({ value, file }) => locate(value.keys, file)),
      ({ value }) => value.id,
    )
    const grants = Object.create(null) as Record<string, PublishedContext["grants"][string]>
    for (const { value, file } of contextParts)
      for (const [component, grant] of Object.entries(value.grants)) {
        if (Object.hasOwn(grants, component))
          throw new DocsError("DOCS_CONTEXT_INVALID", "Declare grants for this component once.", {
            source: file,
            field: component,
          })
        grants[component] = grant
      }
    config = {
      ...config,
      site: {
        ...config.site,
        context: {
          keys: [...keys.values()].map(({ value }) => value),
          grants,
          ...(config.site?.context?.locked?.length && { locked: config.site.context.locked }),
          dimensionBindings: Object.assign(
            {},
            ...contextParts.map(({ value }) => value.dimensionBindings),
          ) as PublishedContext["dimensionBindings"],
        },
      },
    }
  }
  function namedNavigation(
    views: Readonly<Record<string, import("@docs-sdk-dev/core").NavigationViewDefinition>> = {},
    file = source,
  ) {
    if (!views || typeof views !== "object" || Array.isArray(views))
      throw new DocsError("DOCS_NAVIGATION_INVALID", "Expected an object of named views.", {
        source: file,
        field: "navigation.views",
      })
    return Object.entries(views).map(([id, value]) => ({ id, value, file }))
  }
  const navigationEntries = new Map([
    ...indexResources(
      "extension navigation view",
      extensionList.flatMap((extension) =>
        namedNavigation(extension.navigation?.views, registry!.origins.get(extension)),
      ),
      ({ id }) => id,
      false,
    ),
    ...indexResources("navigation view", local.navigation, ({ id }) => id, false),
    ...indexResources(
      "configured navigation view",
      namedNavigation(config.site?.navigation?.views),
      ({ id }) => id,
      false,
    ),
  ])
  for (const [id, { value, file }] of navigationEntries)
    if (
      !id.trim() ||
      (!Array.isArray(value) &&
        (!value ||
          typeof value !== "object" ||
          !("records" in value) ||
          !Array.isArray(value.records)))
    )
      throw new DocsError(
        "DOCS_NAVIGATION_INVALID",
        "Use a stable navigation ID and a tree from defineNavigation().",
        { source: file, field: id },
      )
  if (navigationEntries.size)
    config = {
      ...config,
      site: {
        ...config.site,
        navigation: {
          ...config.site?.navigation,
          views: Object.fromEntries([...navigationEntries].map(([id, { value }]) => [id, value])),
        },
      },
    }
  const { dimensions, editions } = config
  const dimensionDeclarations: import("@docs-sdk-dev/reader").DimensionDeclaration[] = []
  for (const [field, rule] of [
    ["site.access", config.site?.access],
    ["publication.access", config.publication?.access],
  ] as const)
    validateAccessRules(accessRules(rule, field), config.access, field)
  type NavigationNode =
    | import("@docs-sdk-dev/core").NavigationDefinition
    | ReturnType<typeof import("@docs-sdk-dev/core").nav.auto>
  const checkedNavigation = new Set<NavigationNode>()
  const activeNavigation = new Set<NavigationNode>()
  function checkNavigation(nodes: readonly NavigationNode[], file: string) {
    for (const node of nodes) {
      if (!node || typeof node !== "object" || checkedNavigation.has(node)) continue
      if (activeNavigation.has(node))
        throw new DocsError("DOCS_NAVIGATION_INVALID", "Cycle in navigation definitions.", {
          source: file,
          field: "site.navigation",
        })
      activeNavigation.add(node)
      if ("access" in node && node.access !== undefined)
        throw new DocsError(
          "DOCS_ACCESS_UNSUPPORTED",
          "Apply access to the document or collection represented by this navigation item.",
          { source: file, field: "site.navigation" },
        )
      if ((node.kind === "group" || node.kind === "directory") && Array.isArray(node.children))
        checkNavigation(node.children, file)
      activeNavigation.delete(node)
      checkedNavigation.add(node)
    }
  }
  for (const { value, file } of navigationEntries.values())
    if (Array.isArray(value)) checkNavigation(value, file)
  const dimensionValues =
    dimensions !== undefined && !Array.isArray(dimensions)
      ? resolveDimensionValues(
          dimensions as AuthorDimensionDefinitions,
          { navigationViews: config.site?.navigation?.views },
          source,
        )
      : undefined
  const declarations = dimensionValues?.definitions
  if (
    config.scopes !== undefined &&
    (!config.scopes || typeof config.scopes !== "object" || Array.isArray(config.scopes))
  )
    throw new DocsError(
      "DOCS_PROJECT_INVALID",
      "scopes maps semantic identities to dimension definitions.",
      { source, field: "scopes" },
    )
  if (declarations)
    dimensionDeclarations.push({ owner: { kind: "project" }, definitions: declarations, source })
  for (const [scope, settings] of Object.entries(config.scopes ?? {})) {
    if (
      !scope.split("/").every((part) => /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(part)) ||
      !settings?.dimensions
    )
      throw new DocsError(
        "DOCS_PROJECT_INVALID",
        "Expected a semantic scope with dimension definitions.",
        { source, field: "scopes." + scope },
      )
    if ("access" in settings && settings.access !== undefined)
      throw new DocsError(
        "DOCS_ACCESS_UNSUPPORTED",
        "Apply access to a collection to protect its documents.",
        { source, field: "scopes." + scope },
      )
    dimensionDeclarations.push({
      owner: { kind: "scope", scope },
      definitions: defineDimensions(settings.dimensions),
      source,
    })
  }
  const axes = Object.create(null) as Record<string, import("@docs-sdk-dev/reader").Dimension>
  for (const [name, { kind, ...axis }] of Object.entries(declarations ?? {}))
    if (kind !== "preference") axes[name] = axis
  for (const extension of extensionList) {
    if (!extension.dimensions) continue
    dimensionDeclarations.push({
      owner: { kind: "project" },
      definitions: defineDimensions(extension.dimensions),
      source: registry!.origins.get(extension) ?? source,
    })
  }
  const sourceNames = indexResources(
    "source",
    [
      ...local.sources.map(({ value, id, file }) => ({ value, file, id: value.sourceId ?? id })),
      ...extensionList.flatMap((extension) =>
        (extension.sources ?? []).flatMap((value) =>
          isSource(value)
            ? [
                {
                  value,
                  file: registry!.origins.get(extension) ?? source,
                  id:
                    extension.instance && value.sourceId
                      ? [extension.id, extension.instance, value.sourceId].join("/")
                      : value.sourceId,
                },
              ]
            : [],
        ),
      ),
      ...locate(config.sources?.filter((value): value is SourceInstance<any> => isSource(value))),
    ],
    ({ value, id }) => id ?? value.sourceId,
  )
  const connectionEntries = indexResources(
    "connection",
    [
      ...local.connections,
      ...contributions((extension) => extension.connections),
      ...locate(config.connections),
    ],
    ({ value, id }) => value.id ?? id,
  )
  const connections = new Map(
    [...connectionEntries].map(([id, { value }]) => [
      id,
      value.id === id ? value : { ...value, id },
    ]),
  )
  const templateEntries = indexResources(
    "template",
    [
      ...local.templates,
      ...contributions((extension) => extension.templates),
      ...locate(config.templates),
    ],
    ({ value, id }) => value.id ?? id,
  )
  const templateLayers = local.templates.flatMap(({ value, id, file, directory }) => {
    const name = value.id ?? id
    return name && templateEntries.has(name) ? [{ id: name, file, directory }] : []
  })
  const templateOrigins = new Map(
    [...templateEntries].map(([id, { value, file }]) => [value, { id, source: file }]),
  )
  const packagedRevisions = new Map<TemplateDefinition<any>, string>()
  for (const extension of extensionList)
    for (const template of extension.templates ?? []) {
      const location = template.source
      if (
        template.revision ||
        !location ||
        !isPackageModuleSpecifier(location) ||
        packagedRevisions.has(template)
      )
        continue
      const scoped = location.startsWith("@")
      const packageName = location
        .split("/")
        .slice(0, scoped ? 2 : 1)
        .join("/")
      const installed = readDeclaration?.("/node_modules/" + packageName + "/package.json")
      if (installed || scoped)
        packagedRevisions.set(
          template,
          digest(JSON.stringify([extension.id, extension.version, installed?.revision])),
        )
    }
  const resolvedTemplates = new Map<TemplateDefinition<any>, Template<any>>()
  const resolvingTemplates = new Set<TemplateDefinition<any>>()
  function resolveTemplate(template: TemplateDefinition<any>): Template<any> {
    const resolved = resolvedTemplates.get(template)
    if (resolved) return resolved
    const origin = templateOrigins.get(template)
    if (!origin && (!template.id || !template.source))
      throw new DocsError(
        "DOCS_TEMPLATE_UNKNOWN",
        "Add this template under content or supply its ID and source.",
        { source: template.source ?? source },
      )
    if (resolvingTemplates.has(template))
      throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Template inheritance cycle.", {
        source: origin?.source ?? template.source,
      })
    resolvingTemplates.add(template)
    const revision = template.revision ?? packagedRevisions.get(template)
    const value = resolveTemplateDefinition(
      revision ? { ...template, revision } : template,
      origin ?? { id: template.id!, source: template.source! },
      resolveTemplate,
    )
    resolvingTemplates.delete(template)
    resolvedTemplates.set(template, value)
    return value
  }
  const templates = new Map(
    [...templateEntries].map(([id, { value }]) => [id, resolveTemplate(value)]),
  )
  const viewLocations = [
    ...local.views,
    ...contributions((extension) => extension.views),
    ...locate(config.views),
  ]
  type LinkedView = SourceViewDefinition & { id: string }
  const views: LinkedView[] = []
  const viewEntries = new Map<string, Located<ProjectViewDefinition>>()
  const viewSources = new Map<LinkedView, string>()
  const documentViews: LocatedDocumentView[] = []
  const seenViews = new Set<ProjectViewDefinition>()
  for (const { value, file, id: inferred } of viewLocations) {
    if (seenViews.has(value)) continue
    seenViews.add(value)
    if (!isSourceView(value) && !isDocumentView(value))
      throw new DocsError(
        "DOCS_RESOURCE_INVALID",
        "Define a source or document query. Compose authored pages with Document and Include.",
        {
          source: file,
        },
      )
    const id = value.id ?? inferred
    if (!id)
      throw new DocsError("DOCS_RESOURCE_INVALID", "Discover this view or supply its ID.", {
        source: file,
      })
    const previous = viewEntries.get(id)
    if (previous)
      throw new DocsError(
        "DOCS_PROJECT_INVALID",
        `Duplicate view ${id}. Previous definition: ${previous.file}.`,
        { source: file },
      )
    viewEntries.set(id, { value, file })
    if (isSourceView(value)) {
      const view = { ...value, id }
      views.push(view)
      viewSources.set(view, file)
    } else if (isDocumentView(value)) documentViews.push({ ...value, id, file })
  }
  for (const view of views)
    if ("access" in view && view.access !== undefined)
      throw new DocsError(
        "DOCS_ACCESS_UNSUPPORTED",
        "Apply access to the source collection used by this view.",
        { source: viewSources.get(view) },
      )
  for (const view of views)
    if (config.site?.navigation?.views && Object.hasOwn(config.site.navigation.views, view.id))
      throw new DocsError("DOCS_PROJECT_INVALID", "Duplicate navigation view " + view.id, {
        source: entry,
      })
  function configuredItems<T extends { id?: string }>(
    get: (extension: Extension) => readonly T[] | undefined,
    explicit: readonly Located<T>[],
    kind: string,
    discovered: readonly Located<T>[] = [],
  ) {
    const origins = new Map(discovered.map(({ value, id }) => [value, id]))
    const key = ({ value, id }: Located<T>) => value.id ?? id ?? origins.get(value)
    indexResources(kind, explicit, key, false)
    const configured = indexResources(
      kind,
      [
        ...discovered,
        ...extensionList
          .filter((extension) => !defaults.has(extension))
          .flatMap((extension) =>
            locate(get(extension), registry!.origins.get(extension) ?? source),
          ),
        ...explicit,
      ],
      key,
    )
    const contributedDefaults = indexResources(
      kind,
      extensionList
        .filter((extension) => defaults.has(extension))
        .flatMap((extension) => locate(get(extension), registry!.origins.get(extension) ?? source))
        .filter((item) => !key(item) || !configured.has(key(item)!)),
      key,
    )
    return new Map([...contributedDefaults, ...configured])
  }
  const qualified = (value: { source: string; id: string }) =>
    JSON.stringify([value.source, value.id])
  const replacements = new Map<string, Template<any>>()
  for (const rule of config.templateReplacements ?? []) {
    const next = templates.get(rule.use)
    const key = qualified(rule)
    if (!next || !rule.source || !rule.id || replacements.has(key))
      throw new DocsError(
        "DOCS_TEMPLATE_INVALID_CONFIG",
        "Expected a distinct qualified template and a discovered replacement: " + key,
        { source: entry },
      )
    replacements.set(key, next)
  }
  function effectiveTemplate(template: Template<any>) {
    const path = new Set<string>()
    let key = qualified(template)
    while (replacements.has(key)) {
      if (path.has(key))
        throw new DocsError(
          "DOCS_TEMPLATE_INVALID_CONFIG",
          "Template replacement cycle at " + key,
          { source: entry },
        )
      path.add(key)
      if (
        template.sections.some(
          (section) => section.access !== undefined || section.inheritedAccess?.length,
        )
      )
        throw new DocsError(
          "DOCS_ACCESS_UNSUPPORTED",
          "Replace restricted template sections through template inheritance to retain their access rules.",
          { source: template.source },
        )
      template = replacements.get(key)!
      key = qualified(template)
    }
    return template
  }
  const authoredTemplates = replacements.size
    ? new Map(Array.from(templates, ([id, template]) => [id, effectiveTemplate(template)]))
    : templates
  const documentCollections = indexResources(
    "document collection",
    [
      ...local.documentCollections,
      ...contributions((extension) => extension.collections?.filter(isDocumentCollection)),
      ...locate(
        Array.isArray(config.collections) ? config.collections.filter(isDocumentCollection) : [],
      ),
    ],
    ({ value, id }) => value.id ?? id,
  )
  const contractRules = [
    ...indexResources(
      "contract",
      [...contributions((extension) => extension.contracts), ...locate(config.contractRules)],
      ({ value }) => value.id,
    ).values(),
  ].map(({ value }) => value)
  const registeredComponents = indexResources(
    "component",
    [
      ...local.components,
      ...contributions((extension) => extension.components),
      ...locate(registry?.components),
      ...locate(config.components),
    ],
    ({ value }) => value.name,
  )
  const components = [...registeredComponents.values()].map(({ value }) => value)
  const componentSources = new Map(
    [...registeredComponents].map(([name, { file }]) => [name, file]),
  )
  const policy = Object.keys(axes).length
    ? editionPolicy({
        ...editions,
        axes,
        defaultVersion: axes.version?.default ?? editions?.defaultVersion,
      })
    : editions
  function resolveCollection(
    value: SourceCollectionDefinition<any>,
    id: string,
    file: string,
  ): SourceCollection<any> {
    const template = value.template && resolveTemplate(value.template)
    return { ...value, id, source: value.source ?? file, template }
  }
  function resolveCollections() {
    if (config.collections !== undefined && !Array.isArray(config.collections))
      throw new DocsError(
        "DOCS_PROJECT_INVALID",
        "Declare collections as an array of Source-backed definitions.",
        { source, field: "collections" },
      )
    const isSourceCollection = (
      value: NonNullable<DocsConfig["collections"]>[number],
    ): value is Parameters<typeof resolveCollection>[0] => !isDocumentCollection(value)
    const declared = configuredItems(
      (e) => e.collections?.filter(isSourceCollection),
      locate(config.collections?.filter(isSourceCollection)),
      "collection",
      local.collections,
    )
    for (const [id, { file }] of documentCollections)
      if (declared.has(id))
        throw new DocsError("DOCS_PROJECT_INVALID", `Duplicate collection ${id}.`, { source: file })
    const known = new Map(
      [...declared].map(([id, { value, file }]) => [value, resolveCollection(value, id, file)]),
    )
    const groups = new Map([...known.values()].map((value) => [value.id, value]))
    const owners = new Map(declared)
    const queryViews = views.map((view): import("./config.js").SourceView => {
      const { from } = view
      if (isSource(from)) return { ...view, from }
      const registered = known.get(from)
      if (registered && "from" in registered) return { ...view, from: registered }
      const file = viewSources.get(view)!
      const id = from.id
      if (!id)
        throw new DocsError(
          "DOCS_RESOURCE_INVALID",
          "Discover the collection used by this view, or supply its ID.",
          { source: file },
        )
      const prior = owners.get(id)
      if (prior && prior.value !== from)
        throw new DocsError(
          "DOCS_PROJECT_INVALID",
          `Duplicate collection ${id}. Previous definition: ${prior.file}.`,
          { source: file },
        )
      const collection = resolveCollection(from, id, file) as SourceCollection<any>
      owners.set(id, { value: from, file })
      known.set(from, collection)
      if (collection.template) groups.set(id, collection)
      return { ...view, from: collection }
    })
    for (const collection of groups.values())
      validateAccessRules(
        accessRules(collection.access, collection.source ?? collection.id),
        config.access,
        collection.source ?? collection.id,
      )
    return {
      groups,
      owners,
      queryViews,
      queryPaths: new Map(queryViews.map((view, index) => [view, viewSources.get(views[index]!)!])),
    }
  }
  const extensionOwners = new Map<unknown, string>()
  for (const extension of extensionList) {
    const key = extensionIdentity(extension)
    for (const item of [
      ...(extension.templates ?? []),
      ...(extension.sources ?? []),
      ...(extension.collections ?? []),
      ...(extension.components ?? []),
      ...(extension.connections ?? []),
      ...(extension.views ?? []),
      ...Object.values(extension.navigation?.views ?? {}),
      ...(extension.outlines ?? []),
      ...(extension.contexts ?? []),
    ])
      extensionOwners.set(item, key)
  }
  const resourceRows = <T>(
    kind: ProjectResourceOrigin["kind"],
    entries: ReadonlyMap<string, Located<T>>,
  ): ProjectResourceOrigin[] =>
    [...entries].map(([id, { value, file }]) => ({
      kind,
      id,
      file,
      ...(extensionOwners.has(value) && { extension: extensionOwners.get(value) }),
      ...(value &&
        typeof value === "object" &&
        "access" in value &&
        value.access !== undefined && { restricted: true }),
    }))
  let prepared:
    | { session: ReturnType<typeof sourceSession>; groups: ReturnType<typeof resolveCollections> }
    | undefined
  return {
    ...config,
    site: config.site && {
      ...config.site,
      outline: siteOutline ?? undefined,
      ...(navigationEntries.size && {
        navigation: {
          ...config.site.navigation,
          viewSources: Object.fromEntries(
            [...navigationEntries].map(([id, { file }]) => [id, file]),
          ),
        },
      }),
    },
    ...(typeof config.site?.outline === "string" && { outlineDefault: config.site.outline }),
    ...(outlineEntries.size && { outlineViews: namedOutlines }),
    ...(metadataLayers.length && { metadataLayers }),
    ...(templateLayers.length && { templateLayers }),
    ...(local.navigation.length && {
      navigationLayers: local.navigation.map(({ id, file, directory }) => ({
        id: id!,
        file,
        directory,
      })),
    }),
    ...(local.values.length && { valueLayers: local.values }),
    ...(ogTemplates.length && { ogTemplates }),
    ...(ogRenderers.length && { ogRenderers }),
    ...(dimensionDeclarations.length && { dimensionDeclarations }),
    ...(dimensionValues &&
      Object.keys(dimensionValues.sources).length && {
        derivedDimensionSources: dimensionValues.sources,
      }),
    ...(documentViews.length && { documentViews }),
    pages: [
      ...new Map(
        [...contributions((extension) => extension.pages), ...locate(config.pages)].map(
          ({ value, file }) => [value, { ...value, file: value.file ?? file }],
        ),
      ).values(),
    ],
    examples: [
      ...new Set([
        ...(config.examples ?? []),
        ...extensionList.flatMap((extension) => extension.examples ?? []),
      ]),
    ],
    redirects: [
      ...new Set([
        ...(config.redirects ?? []),
        ...extensionList.flatMap((extension) => extension.redirects ?? []),
      ]),
    ],
    dimensions: declarations
      ? Object.keys(axes).length
        ? Object.keys(axes)
        : undefined
      : (dimensions as readonly string[] | undefined),
    editions: policy,
    ...(registry && { registry, extensionActivations }),
    ...(siteThemes.length && { siteThemes }),
    ...(persistenceModules.length && { persistenceModules }),
    components,
    componentSources,
    resourceOrigins: () => [
      ...resourceRows("template", templateEntries),
      ...resourceRows("connection", connectionEntries),
      ...resourceRows("source", sourceNames),
      ...resourceRows("collection", prepared?.groups.owners ?? new Map()),
      ...resourceRows("collection", documentCollections),
      ...resourceRows("view", viewEntries),
      ...resourceRows("navigation", navigationEntries),
      ...local.values.map(({ id, file }): ProjectResourceOrigin => ({
        kind: "value",
        id: id ?? file,
        file,
      })),
      ...resourceRows("outline", outlineEntries),
      ...resourceRows("component", registeredComponents),
      ...extensionList.map((extension): ProjectResourceOrigin => ({
        kind: "extension",
        id: extensionIdentity(extension),
        file: origins.get(extension) ?? source,
      })),
      ...[
        ...new Map([
          ...contexts.flatMap(({ value, file }) =>
            value.keys.map(
              (key) =>
                [
                  key.id,
                  {
                    kind: "context" as const,
                    id: key.id,
                    file,
                    extension: extensionOwners.get(value),
                    values: key.values?.filter(
                      (item): item is string | number | boolean | null =>
                        item === null ||
                        typeof item === "string" ||
                        typeof item === "number" ||
                        typeof item === "boolean",
                    ),
                  },
                ] as const,
            ),
          ),
          ...(config.site?.context?.keys ?? [])
            .filter(
              (key) =>
                !contexts.some(({ value }) =>
                  value.keys.some((candidate) => candidate.id === key.id),
                ),
            )
            .map(
              (key) => [key.id, { kind: "context" as const, id: key.id, file: source }] as const,
            ),
        ]).values(),
      ],
    ],
    contractRules,
    connections,
    templates: authoredTemplates,
    configuredSources: new Map([...sourceNames].map(([id, { value }]) => [id, value])),
    async pageSource(page, kind) {
      const binding = page.meta?.sourceBinding
      if (!prepared || binding === null || page.git) return
      const explicit = record(binding) && typeof binding.source === "string" ? binding : undefined
      if (
        binding !== undefined &&
        (!explicit || (explicit?.record !== undefined && typeof explicit.record !== "string"))
      )
        throw new DocsError(
          "DOCS_SOURCE_INVALID",
          "Use sourceBinding with a Source name and optional record ID.",
          {
            source: page.file,
            field: "sourceBinding",
          },
        )
      const owner = page.file.replace(/(?:\.doc)?\.[^.]+$/, "")
      const sources = [...sourceNames]
      let candidates = explicit
        ? sources.filter(([id]) => id === explicit.source)
        : sources.filter(
            ([, { file }]) =>
              file &&
              /\.source\.[cm]?[jt]s$/.test(file) &&
              file.replace(/\.source\.[cm]?[jt]s$/, "") === owner,
          )
      const companion = !explicit && candidates.length > 0
      if (!explicit && !companion) {
        for (let dir = posix.dirname(page.file); dir !== "."; dir = posix.dirname(dir)) {
          candidates = sources.filter(
            ([, { file }]) =>
              file && /\/source\.[cm]?[jt]s$/.test(file) && posix.dirname(file) === dir,
          )
          if (candidates.length) break
        }
      }
      if (!explicit && !candidates.length) return
      if (candidates.length !== 1)
        throw new DocsError(
          "DOCS_SOURCE_CONFLICT",
          candidates.length
            ? "Several Sources claim this page. Select one by name with sourceBinding."
            : "The page refers to an unknown Source.",
          { source: page.file, field: "sourceBinding" },
        )
      const [id, { value, file }] = candidates[0]!
      const session = prepared.session
      const records: readonly SourceRecord<unknown>[] = (
        await session.select({ id, from: value, source: file })
      ).filter((item) => (kind === "data" ? item.data !== undefined : item.replace !== undefined))
      if (kind === "body" && !explicit && !records.length) return
      const recordId = explicit && typeof explicit.record === "string" ? explicit.record : undefined
      const named = recordId ?? page.id
      const matching = records.filter((item) => item.id === named)
      // A directory Source is available to other pages without making them consumers.
      if (!explicit && !companion && !matching.length) return
      const variants = matching.length || recordId || (!explicit && !companion) ? matching : records
      return {
        axes: new Set(variants.flatMap((item) => Object.keys(item.dimensions ?? {}))),
        select(context) {
          const request = { ...page.dimensions, ...page.contextScope?.values, ...context }
          const ids = new Set(
            variants
              .filter((item) =>
                Object.entries(item.dimensions ?? {}).every(
                  ([name, selected]) => request[name] === selected,
                ),
              )
              .map((item) => item.id),
          )
          const selected =
            ids.size > 1
              ? undefined
              : resolveContext(
                  variants.map((item) => ({ context: item.dimensions ?? {}, item })),
                  request,
                )
          if (
            selected?.status !== "exact" ||
            (kind === "data" && !record(selected.value.item.data))
          )
            throw new DocsError(
              "DOCS_SOURCE_INVALID",
              ids.size > 1 || selected?.status === "ambiguous"
                ? "The Source has multiple matching records. Set sourceBinding.record."
                : "No matching Source " + kind + " record is available for this page.",
              { source: page.file, field: "sourceBinding" },
            )
          const item = selected.value.item
          const source = item.source ?? file
          return {
            binding: { source: id, record: item.id },
            data: record(item.data) ? item.data : undefined,
            body: item.replace,
            provenance: [
              ...[...new Set([file, source].filter((name): name is string => !!name))].map(
                (source) => ({ source }),
              ),
              ...(item.provenance ?? []),
            ],
            access: session.recordRules(item, source ?? page.file),
          }
        },
      }
    },
    sourceReceipts: () => prepared?.session.receipts ?? [],
    sourceDiagnostics: () => prepared?.session.reported ?? [],
    async prepareSources(
      read,
      files,
      inspect,
      reuse,
      extraction,
      readModule,
      snapshotRevisionWith,
      generation,
      prepareRoutes,
      includeDrafts,
    ) {
      const independent = [...sourceNames].map(([id, { value: from, file }]) => ({
        id,
        from,
        source: file,
      }))
      const examplesPath = "content/examples/"
      if (
        !sourceNames.has("examples/content/examples") &&
        files.some(
          (file) =>
            file.startsWith(examplesPath) && isConventionExample(file.slice(examplesPath.length)),
        )
      )
        independent.push({
          id: "examples/content/examples",
          from: discoverExamples({ root: "content/examples" }),
          source: examplesPath,
        })
      const examplePath = colocatedExamplePath(config.pageDiscovery)
      const colocatedId = "examples/root"
      const colocated =
        !sourceNames.has(colocatedId) && files.some(examplePath)
          ? {
              id: colocatedId,
              from: discoverExamples({
                root: ".",
                discover: [exampleDiscovery.convention(examplePath)],
              }),
              source: "content",
            }
          : undefined
      if (colocated) independent.push(colocated)
      const session = sourceSession(
        read,
        files,
        readDeclaration,
        independent,
        inspect || independent.length > 0,
        reuse,
        extraction,
        readModule,
        snapshotRevisionWith,
        generation,
        includeDrafts,
      )
      const routeModules = new Map(local.sources.map(({ file, value }) => [file, value]))
      const consumers = new Set<string>()
      await prepareRoutes?.(async (file, parents) => {
        const from = routeModules.get(file)
        if (!from)
          throw new DocsError(
            "DOCS_ROUTE_PARAMETERS",
            "Use a captured project Source to enumerate this route.",
            { source: file },
          )
        consumers.add(file)
        const records = await session.routeRecords(from, file, parents)
        return records.map((record) => ({
          key: record.id,
          slug: record.slug ?? record.id,
          parameters:
            record.data && typeof record.data === "object" && "params" in record.data
              ? (record.data as { params?: unknown }).params
              : undefined,
          access: session.recordRules(record, record.source ?? file),
          provenance: [
            { source: file },
            ...(record.source && record.source !== file ? [{ source: record.source }] : []),
            ...(record.provenance ?? []),
          ],
        }))
      })
      // Colocated code becomes public through its document's example placement and access rules.
      const publishedInputs = independent.filter(
        (input) => input !== colocated && !consumers.has(input.source),
      )
      const registerPlacements = (effective: ReturnType<typeof resolveCollections>) => {
        const inputs = [...effective.groups.values()]
        const placements = viewCollections(effective.queryViews, [...inputs, ...independent])
        const viewParents = effective.queryViews.flatMap((view) =>
          isSource(view.from) || view.from.access === undefined ? [] : [view.from],
        )
        for (const collection of viewParents)
          validateAccessRules(
            accessRules(collection.access, collection.source ?? collection.id),
            config.access,
            collection.source ?? collection.id,
          )
        session.registerCollections([
          ...new Set([...inputs, ...viewParents]),
          ...placements.map((placement) => {
            const { access, ...configuration } = placement
            return access === undefined ? placement : configuration
          }),
        ])
        return { inputs, placements }
      }
      const effective = resolveCollections()
      const { inputs, placements } = registerPlacements(effective)
      const published = await session.publish(publishedInputs)
      const direct = inputs.filter((item) => !item.template)
      const privateFacts = publishedInputs.length
        ? (await session.collect(publishedInputs, false, (record) => !record.document)).entities
        : []
      prepared = { session, groups: effective }
      const collected = await session.collect(direct)
      const standalone = await session.collect(
        publishedInputs,
        false,
        (record) => !!record.document,
      )
      const templatedAssets = await session.collect(
        inputs.filter((collection) => collection.template),
        false,
        (record) => !!record.assets?.length,
      )
      const navigationViews = await placeSourceViews(
        session,
        effective.queryViews,
        placements,
        collected,
        standalone,
        effective.queryPaths,
        routeStyle(
          declarations ? Object.keys(axes) : (dimensions as readonly string[] | undefined),
          urlPolicy(config.urls, editionPolicy(policy)),
          editionPolicy(policy),
        ),
        policy?.defaultLocale,
        localeDimension(policy),
      )
      const examples = new Map<string, import("@docs-sdk-dev/core").DefinedExample>()
      for (const collection of [
        ...inputs,
        ...publishedInputs,
        ...placements,
        ...(colocated ? [colocated] : []),
      ]) {
        const members = isSource(collection.from) ? [collection.from] : collection.from
        if (!members.some((source) => "exampleSource" in source && source.exampleSource)) continue
        for (const record of await session.select(collection))
          if (record.example) examples.set(JSON.stringify(record.example), record.example)
      }
      for (const [path, bytes] of [...templatedAssets.assets, ...published.assets]) {
        const prior = collected.assets.get(path)
        if (prior && !Buffer.from(prior).equals(bytes))
          throw new DocsError("DOCS_SOURCE_ASSET", "Conflicting source asset " + path, {
            source: path,
          })
        collected.assets.set(path, bytes)
      }
      for (const [path, rules] of [...templatedAssets.assetAccess, ...published.assetAccess])
        collected.assetAccess.set(path, [...(collected.assetAccess.get(path) ?? []), ...rules])
      return {
        ...collected,
        entities: [...collected.entities, ...published.facts],
        relations: published.relations,
        published: published.receipts,
        privateFacts,
        navigationViews,
        examples: [...examples.values()],
      }
    },
    collections() {
      const registryInput = prepared
      if (!registryInput) return Object.create(null) as ReturnType<ProjectDefinition["collections"]>
      const {
        session,
        groups: { groups: effective },
      } = registryInput
      const registry = Object.create(null) as ReturnType<ProjectDefinition["collections"]>
      if (replacements.size) {
        const known = new Set(
          [
            ...templates.values(),
            ...[...effective.values()].flatMap((collection) =>
              collection.template ? [collection.template] : [],
            ),
          ].map(qualified),
        )
        for (const key of replacements.keys())
          if (!known.has(key))
            throw new DocsError(
              "DOCS_TEMPLATE_UNKNOWN",
              "No template matches the configured replacement " + key,
              { source: entry },
            )
      }
      for (const [id, original] of effective) {
        if (!original.template) continue
        const template = replacements.size
          ? effectiveTemplate(original.template)
          : original.template
        const collection = { ...original, template }
        const scope = collection.scope ?? id
        const sources = isSource(collection.from) ? [collection.from] : collection.from
        const declared = sources.every((source) => source.cache && source.inputs)
        const cache = declared
          ? {
              revision: JSON.stringify(
                sources.map((source) => [
                  source.sourceId,
                  source.implementationRevision,
                  source.cache,
                ]),
              ),
              inputs: [
                ...new Set(
                  sources.flatMap((source) =>
                    source.inputs!.map((input) => (typeof input === "string" ? input : input.path)),
                  ),
                ),
              ],
            }
          : undefined
        registry[id] = {
          ...prepareCollection({ ...collection, scope }, () => session.select(collection), cache),
          generated: true,
        }
      }
      return registry
    },
  }
}
