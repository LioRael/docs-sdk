import satisfies from "semver/functions/satisfies.js"
import type { Connection, ProjectViewDefinition } from "./project-resources.js"
import type { PublishedContext } from "./context.js"
import {
  defineDimensions,
  createDimensionInspector,
  type DimensionValue,
  type DimensionValueId,
  type Dimension,
  type PersistenceAdapter,
  type PersistenceMigration,
  type Context,
  type EntityInput,
  type EntityVariant,
  type Resolution,
  isEntityId,
  isSoftwarePackageName,
} from "@docs-sdk-dev/reader"
import { isJsonValue } from "./content-schema.js"
import {
  contentProjections,
  createContent,
  projectRegisteredBlock,
  type ContentType,
} from "./content-registry.js"
import {
  validateData,
  readEntityData,
  schemaDescriptor,
  type DataSchema,
  type EntityDefinition,
  type InputOf,
  type OutputOf,
} from "./extension-schema.js"
export { defineEntityType } from "./extension-schema.js"
import type { ComponentDefinition } from "./components.js"
import { DocsError } from "./model.js"
import { isSourceAssetPath } from "./source-path.js"
import type { TemplateDefinition } from "./template.js"
import type { DocumentCollection, SourceCollectionDefinition } from "./authoring.js"
import type { SourceInstance } from "./source.js"
import { describeOperations, type Operation } from "./operations.js"
import type { Contract } from "./contracts.js"
import { isDocumentationEventName, type DocumentationEventHandlers } from "./events.js"

export { defineContentType, createContent, content } from "./content-registry.js"

export interface RelationDefinition {
  name: `${string}/${string}`
  from: string
  to: string
  context: "compatible" | "explicit"
  impact: "none" | "dependants"
  ordered?: boolean
  cardinality?: "one" | "many"
}
export function defineRelationType<const R extends RelationDefinition>(relation: R) {
  return relation
}

/** Optional, version-matched authoring guidance from an installed package. */
export interface ExtensionSkill {
  package: string
  path: string
  tasks: readonly string[]
}

export interface SiteThemeLayer {
  id: string
  server: string
  client?: string
  /** The client entry imports its own styles and does not rely on eager Site feature styles. */
  clientStyles?: "self-contained"
  export?: string
  package?: true
  factory?: { options?: import("./content-schema.js").JsonValue }
}

type ExtensionDimensions = Readonly<
  Record<string, Dimension & { kind: "preference"; values: readonly DimensionValue[] }>
>

export interface Extension {
  id: string
  version: string
  /** A stable local name when the same extension is enabled more than once. */
  instance?: string
  /** Supported versions of @docs-sdk-dev/core. Use an npm peer dependency as well. */
  sdk?: string
  skill?: ExtensionSkill | false
  extends?: readonly Extension[]
  requires?: Readonly<Record<string, string>>
  optionalRequires?: Readonly<Record<string, string>>
  views?: readonly ProjectViewDefinition[]
  outlines?: readonly (import("@docs-sdk-dev/reader").OutlineDefinition & { id: string })[]
  contexts?: readonly PublishedContext[]
  /** Runtime adapters for hosts using this registry directly. */
  persistenceAdapters?: readonly PersistenceAdapter[]
  persistenceMigrations?: Readonly<Record<string, PersistenceMigration>>
  /** Root-relative or package entry modules loaded by the standalone Site host. */
  persistenceModules?: readonly string[]
  /** Language packs for the default Web theme, keyed by a BCP 47 locale. */
  siteThemes?: readonly SiteThemeLayer[]
  themeLabels?: readonly { locale: string; labels: Readonly<Record<string, string>> }[]
  metadata?: readonly import("./metadata-authoring.js").MetadataDefinition[]
  ogTemplates?: readonly import("./og.js").OgTemplateDefinition[]
  ogRenderers?: readonly import("./og.js").OgRendererDefinition[]
  connections?: readonly Connection[]
  examples?: readonly import("./source-reference.js").DefinedExample[]
  pages?: readonly (Omit<import("./template.js").PageInput, "file"> & { file?: string })[]
  redirects?: readonly import("./outputs.js").Redirect[]
  dimensions?: ExtensionDimensions
  operations?: readonly Operation<any, any, any>[]
  /** Event subscriptions installed explicitly by the applicable host. */
  events?: DocumentationEventHandlers
  contentTypes?: readonly ContentType[]
  entityTypes?: readonly EntityDefinition[]
  relations?: readonly RelationDefinition[]
  components?: readonly ComponentDefinition<any>[]
  navigation?: {
    views?: Readonly<
      Record<string, readonly import("./navigation-builder.js").NavigationDefinition[]>
    >
    transform?: import("./navigation-builder.js").NavigationTransform
  }
  sources?: readonly SourceInstance<any>[]
  collections?: readonly (DocumentCollection | SourceCollectionDefinition<any>)[]
  templates?: readonly TemplateDefinition<any>[]
  contracts?: readonly Contract[]
}
/** Configure how this activation contributes resources to the project. */
export interface ExtensionActivation {
  extension: Extension
  mode: "normal" | "defaults"
}

export function defineExtension<const E extends Extension>(extension: E): E {
  return extension
}

type ExtensionIdentity =
  "id" | "version" | "instance" | "sdk" | "extends" | "requires" | "optionalRequires"

/** Select optional capabilities explicitly while retaining identity and dependency declarations. */
export function selectExtension<
  const E extends Extension,
  const K extends Exclude<keyof E, ExtensionIdentity>,
>(extension: E, keys: readonly K[]): Pick<E, K | Extract<keyof E, ExtensionIdentity>> {
  const { id, version, instance, sdk, extends: parents, requires, optionalRequires } = extension
  return Object.assign(
    { id, version, instance, sdk, extends: parents, requires, optionalRequires },
    Object.fromEntries(keys.map((key) => [key, extension[key]])),
  ) as Pick<E, K | Extract<keyof E, ExtensionIdentity>>
}

export function configureExtension<S extends DataSchema, E extends Extension>(
  schema: S,
  configure: (options: OutputOf<S>) => E,
) {
  return (options: InputOf<S>) => configure(validateData(schema, options, "extension options"))
}

type Dependencies<E> = E extends { extends: readonly (infer D)[] } ? E | Dependencies<D> : E
type Declarations<E, K extends string> = E extends Record<K, readonly (infer D)[]> ? D : never
type Registered<E, K extends string> = Declarations<Dependencies<E>, K>
type Dimensions<E> = E extends { dimensions: infer D extends ExtensionDimensions } ? D : never
type DimensionKeys<D> = D extends unknown ? keyof D : never
type RegisteredDimensions<D> = {
  readonly [K in DimensionKeys<D>]: Extract<D, Record<K, unknown>>[K]
}
type ContextChoices<D extends ExtensionDimensions> = {
  [K in keyof D]?: DimensionValueId<D[K]["values"][number]>
}
type EntityBuilder<D extends EntityDefinition> = {
  ref(path: string): { entity: `${D["name"]}:${string}` }
  fact(
    path: string,
    data: InputOf<D["schema"]>,
    metadata: Pick<EntityInput, "provenance" | "context" | "relations">,
  ): EntityInput<InputOf<D["schema"]>>
}
type EntityBuilders<D extends EntityDefinition> = { [E in D as E["name"]]: EntityBuilder<E> }
type DataOfRef<D, Ref> =
  D extends EntityDefinition<infer N, infer S>
    ? Ref extends `${N}:${string}`
      ? OutputOf<S>
      : never
    : never
type Resolve = (
  id: string,
  context: Context,
) => Resolution<EntityVariant> | Promise<Resolution<EntityVariant>>

export function extensionIdentity(extension: Pick<Extension, "id" | "instance">) {
  return extension.instance === undefined ? extension.id : `${extension.id}#${extension.instance}`
}

/** Resolve trusted producer definitions without installing anything or importing a UI/runtime adapter. */
export function createRegistry<const E extends readonly Extension[]>({
  extensions,
  origins,
  sdkVersion,
}: {
  extensions: E
  origins?: ReadonlyMap<Extension, string>
  sdkVersion?: string
}) {
  const definitions = new Map<string, Extension>()
  const sources = new Map(origins)
  const fail = (message: string, extension?: Extension): never => {
    throw new DocsError("DOCS_EXTENSION_CONFLICT", message, {
      source: extension && sources.get(extension),
    })
  }
  function collect(extension: Extension, parent?: Extension) {
    const origin = parent && sources.get(parent)
    if (origin && !sources.has(extension)) sources.set(extension, origin)
    if (
      typeof extension?.id !== "string" ||
      !/^[a-z][a-z0-9./-]*$/.test(extension.id) ||
      typeof extension.version !== "string" ||
      !extension.version.trim() ||
      (extension.instance !== undefined &&
        !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(extension.instance))
    )
      fail("Expected a stable extension ID, version and optional instance name.", extension)
    const id = extensionIdentity(extension)
    const skill = extension.skill
    if (
      skill !== undefined &&
      skill !== false &&
      (!skill ||
        typeof skill.package !== "string" ||
        !isSoftwarePackageName(skill.package) ||
        typeof skill.path !== "string" ||
        !isSourceAssetPath(skill.path) ||
        !skill.path.endsWith(".md") ||
        !Array.isArray(skill.tasks) ||
        !skill.tasks.length ||
        skill.tasks.some((task) => typeof task !== "string" || !task.trim()))
    )
      fail("Invalid Skill descriptor on " + id + ".", extension)
    if (sdkVersion && extension.sdk !== undefined && !satisfies(sdkVersion, extension.sdk))
      fail(
        `Extension ${id} requires Docs SDK ${extension.sdk}. Installed version is ${sdkVersion}.`,
        extension,
      )
    if (
      extension.navigation?.transform !== undefined &&
      typeof extension.navigation.transform !== "function"
    )
      fail("Invalid navigation transform on " + id + ".", extension)
    if (
      extension.events &&
      Object.entries(extension.events).some(
        ([name, sink]) => !isDocumentationEventName(name) || typeof sink !== "function",
      )
    )
      fail("Invalid documentation event subscription on " + id + ".", extension)
    const existing = definitions.get(id)
    if (existing) {
      if (existing !== extension)
        fail(
          `Conflicting definitions of extension ${id}. Reference the same descriptor or give each instance a distinct name.`,
          extension,
        )
      return
    }
    definitions.set(id, extension)
    extension.extends?.forEach((dependency) => collect(dependency, extension))
  }
  extensions.forEach((extension) => collect(extension))
  const visiting = new Set<string>()
  const installed = new Map<string, Extension>()
  function visit(extension: Extension) {
    const id = extensionIdentity(extension)
    if (visiting.has(id)) fail(`Extension cycle: ${[...visiting, id].join(" → ")}.`, extension)
    if (installed.has(id)) return
    visiting.add(id)
    extension.extends?.forEach(visit)
    for (const [dependencies, optional] of [
      [extension.requires, false],
      [extension.optionalRequires, true],
    ] as const) {
      for (const [name, version] of Object.entries(dependencies ?? {}).sort(([a], [b]) =>
        a < b ? -1 : 1,
      )) {
        const dependency = definitions.get(name)
        if (!dependency) {
          if (!optional)
            fail(
              `Extension ${id} requires ${name} at ${version}. Enable a compatible extension.`,
              extension,
            )
          continue
        }
        if (dependency.version !== version && !satisfies(dependency.version, version))
          fail(
            `Extension ${id} requires ${name} at ${version}. Enabled version is ${dependency.version}.`,
            extension,
          )
        visit(dependency)
      }
    }
    visiting.delete(id)
    installed.set(id, extension)
  }
  extensions.forEach(visit)
  const ordered = [...installed.values()]
  const dimensions = Object.create(null) as Record<string, ExtensionDimensions[string]>
  const persistenceAdapters = new Map<string, PersistenceAdapter>()
  const persistenceMigrations = Object.create(null) as Record<string, PersistenceMigration>
  for (const extension of ordered) {
    for (const adapter of extension.persistenceAdapters ?? []) {
      if (
        persistenceAdapters.has(adapter.id) ||
        ["local", "session", "cookie", "memory"].includes(adapter.id)
      )
        fail(`Conflicting persistence adapter ${adapter.id}.`, extension)
      persistenceAdapters.set(adapter.id, adapter)
    }
    for (const [id, migrate] of Object.entries(extension.persistenceMigrations ?? {})) {
      if (!id.trim() || typeof migrate !== "function" || Object.hasOwn(persistenceMigrations, id))
        fail(`Invalid or duplicate persistence migration ${id}.`, extension)
      persistenceMigrations[id] = migrate
    }
  }
  const operations = ordered.flatMap((e) => e.operations ?? [])
  if (new Set(operations.map((o) => o.id)).size !== operations.length)
    fail("Duplicate extension operation ID.")
  for (const extension of ordered)
    for (const [name, choice] of Object.entries(extension.dimensions ?? {})) {
      if (Object.hasOwn(dimensions, name)) fail(`Conflicting extension dimension ${name}.`)
      dimensions[name] = choice
    }
  defineDimensions(dimensions)
  const types = ordered.flatMap((e) => e.contentTypes ?? [])
  type Content = Extract<Registered<E[number], "contentTypes">, ContentType>
  type Entity = Extract<Registered<E[number], "entityTypes">, EntityDefinition>
  type Choices = RegisteredDimensions<Dimensions<Dependencies<E[number]>>>
  const content = createContent({ extensions: types as Content[] })
  const projections = contentProjections(types)
  const entities = new Map<string, EntityDefinition>()
  const entityBuilders = Object.create(null) as Record<string, EntityBuilder<EntityDefinition>>
  for (const type of ordered.flatMap((e) => e.entityTypes ?? [])) {
    if (
      entities.has(type.name) ||
      !/^[a-z][a-z0-9-]*$/.test(type.name) ||
      !Number.isSafeInteger(type.version) ||
      type.version < 1
    )
      fail(`Invalid or duplicate entity type ${type.name}.`)
    entities.set(type.name, type)
    const ref = (path: string) => {
      const id = `${type.name}:${path}` as const
      if (!isEntityId(id)) throw new DocsError("DOCS_ENTITY_INVALID_ID", `Invalid entity ID ${id}.`)
      return { entity: id }
    }
    entityBuilders[type.name] = {
      ref,
      fact(path, data, metadata) {
        readEntityData(type, data, type.version)
        return {
          ...metadata,
          id: ref(path).entity,
          type: type.name,
          schemaVersion: type.version,
          data,
        }
      },
    }
  }
  const relations = new Map<string, RelationDefinition>()
  for (const relation of ordered.flatMap((e) => e.relations ?? [])) {
    if (
      !/^[a-z][a-z0-9.-]*\/[a-z][a-z0-9-]*$/.test(relation.name) ||
      relations.has(relation.name) ||
      !/^[a-z][a-z0-9-]*$/.test(relation.from) ||
      !/^[a-z][a-z0-9-]*$/.test(relation.to) ||
      (relation.cardinality !== undefined && !["one", "many"].includes(relation.cardinality)) ||
      (relation.ordered !== undefined && typeof relation.ordered !== "boolean") ||
      (relation.context === "explicit" && relation.impact === "dependants") ||
      !["compatible", "explicit"].includes(relation.context) ||
      !["none", "dependants"].includes(relation.impact)
    )
      fail(`Invalid or duplicate relation type ${relation.name}.`)
    relations.set(relation.name, relation)
  }
  const components = ordered.flatMap((e) => e.components ?? [])
  for (const type of types) {
    if (!type.mdx) continue
    components.push({
      name: type.mdx,
      contentType: type.id,
      allowsSource: type.allowsSource,
      schema: type.schema,
      projection: {
        semantic({ props, children }) {
          if (type.kind === "inline") {
            const body = children[0]
            if (children.length !== 1 || body?.type !== "paragraph")
              throw new DocsError(
                "DOCS_COMPONENT_PROJECTION",
                `${type.id} requires inline children.`,
              )
            return [
              {
                type: "paragraph",
                children: [{ ...type.project(props), children: body.children }],
              },
            ]
          }
          if (!isJsonValue(props))
            throw new DocsError(
              "DOCS_EXTENSION_SCHEMA",
              `Expected portable attributes for ${type.id}.`,
            )
          return projectRegisteredBlock(type, props, children)
        },
      },
    })
  }
  type R = Extract<Registered<E[number], "relations">, RelationDefinition>
  const relation = <Name extends R["name"]>(
    name: Name,
    from: { entity: `${Extract<R, { name: Name }>["from"]}:${string}` },
    to: { entity: `${Extract<R, { name: Name }>["to"]}:${string}` },
    options: Pick<
      import("@docs-sdk-dev/reader").RelationContribution,
      "provenance" | "order" | "sourceContext" | "targetContext"
    >,
  ): typeof options & { type: Name; source: typeof from.entity; target: typeof to.entity } => {
    const definition = relations.get(name)
    if (
      !definition ||
      !from.entity.startsWith(definition.from + ":") ||
      !to.entity.startsWith(definition.to + ":")
    )
      throw new DocsError("DOCS_RELATION_UNKNOWN", `Invalid endpoints for ${name}.`)
    return { ...options, type: name, source: from.entity, target: to.entity }
  }
  const descriptor = ordered.map((e) => ({
    id: e.id,
    version: e.version,
    ...(e.instance && { instance: e.instance }),
    ...(e.sdk && { sdk: e.sdk }),
    ...(e.optionalRequires && { optionalRequires: e.optionalRequires }),
    dependencies: [
      ...new Set([
        ...(e.extends ?? []).map(extensionIdentity),
        ...Object.keys(e.requires ?? {}).sort(),
      ]),
    ],
    ...(e.requires && { requires: e.requires }),
    ...(e.navigation?.transform && { hooks: ["navigation.transform"] }),
    ...(e.navigation?.views && { navigationViews: Object.keys(e.navigation.views).sort() }),
    ...(e.events && { events: Object.keys(e.events).sort() }),
    components: (e.components ?? []).map((c) => c.name),
    contentTypes: (e.contentTypes ?? []).map(({ id, name, version, kind, schema, mdx }) => ({
      id,
      name,
      version,
      kind,
      ...(mdx && { mdx }),
      ...schemaDescriptor(schema, id),
    })),
    entityTypes: (e.entityTypes ?? []).map(({ name, version, schema }) => ({
      name,
      version,
      ...schemaDescriptor(schema, name),
    })),
    relations: (e.relations ?? []).map(
      ({ name, from, to, context, impact, cardinality, ordered }) => ({
        name,
        from,
        to,
        context,
        impact,
        cardinality,
        ordered,
      }),
    ),
    dimensions: e.dimensions,
    operations: describeOperations(e.operations ?? []),
    collections: (e.collections ?? []).flatMap(({ id }) => (id ? [id] : [])),
    templates: (e.templates ?? []).flatMap(({ id }) => (id ? [id] : [])),
    contracts: (e.contracts ?? []).map((c) => c.id),
    ...(e.outlines?.length && { outlines: e.outlines.map(({ id }) => id) }),
    ...(e.views?.length && {
      views: e.views.flatMap((view) => ("id" in view && view.id ? [view.id] : [])),
    }),
    ...(e.connections?.length && {
      connections: e.connections.flatMap((connection) => (connection.id ? [connection.id] : [])),
    }),
    ...(e.contexts?.length && {
      contexts: e.contexts.flatMap((context) => context.keys.map((key) => key.id)),
    }),
    ...(e.metadata?.length && { metadata: e.metadata.length }),
    ...(e.persistenceAdapters?.length && {
      persistenceAdapters: e.persistenceAdapters.map(({ id }) => id),
    }),
    ...(e.persistenceMigrations && {
      persistenceMigrations: Object.keys(e.persistenceMigrations).sort(),
    }),
    ...(e.ogTemplates?.length && { ogTemplates: e.ogTemplates.map(({ id }) => id) }),
    ...(e.ogRenderers?.length && { ogRenderers: e.ogRenderers.map(({ id }) => id) }),
  }))
  let dimensionInspector: ReturnType<typeof createDimensionInspector> | undefined
  return {
    descriptor,
    persistence: {
      adapters: [...persistenceAdapters.values()] as Extract<
        Registered<E[number], "persistenceAdapters">,
        PersistenceAdapter
      >[],
      migrations: persistenceMigrations,
    },
    content,
    projections,
    components,
    ordered,
    origins: sources,
    entities,
    relations,
    relation,
    dimensions: dimensions as Choices,
    context(request: ContextChoices<Choices> = {}): ContextChoices<Choices> {
      for (const key of Object.keys(request))
        if (!Object.hasOwn(dimensions, key))
          throw new DocsError("DOCS_CONTEXT_INVALID", `Unknown registered reading choice ${key}.`)
      dimensionInspector ??= createDimensionInspector({
        documents: [],
        dimensionPolicy: { axes: dimensions, order: [] },
      })
      const result = dimensionInspector.inspect(
        { scope: "", id: "" },
        { requested: request as Context },
      )
      const invalid = result.reasons.find(({ reason }) => reason === "value")
      if (invalid)
        throw new DocsError(
          "DOCS_CONTEXT_UNAVAILABLE",
          "Unsupported " + invalid.key + " choice: " + invalid.requested,
          { field: invalid.key },
        )
      return result.effective as ContextChoices<Choices>
    },
    operations: operations as Extract<
      Registered<E[number], "operations">,
      Operation<any, any, any>
    >[],
    entity: entityBuilders as EntityBuilders<Entity>,
    async read<const Id extends `${Entity["name"]}:${string}`>(
      reader: { resolve: Resolve },
      ref: { entity: Id },
      context: Context = {},
    ): Promise<Resolution<EntityVariant<DataOfRef<Entity, Id>>>> {
      const type = entities.get(ref.entity.split(":")[0]!)
      if (!type) throw new DocsError("DOCS_EXTENSION_UNKNOWN", `Unregistered entity ${ref.entity}.`)
      const result = await reader.resolve(ref.entity, context)
      return result.status === "exact"
        ? {
            status: "exact",
            value: {
              ...result.value,
              data: readEntityData(type, result.value.data, result.value.schemaVersion ?? 1),
            },
          }
        : result
    },
  }
}
