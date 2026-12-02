import { defineContext, readingContext, type ReadingPreferences, type Context, type EntityInput, type EntityVariant, type Resolution, isEntityId } from "@docs-sdk-dev/reader"
import { extensionAttributes, isJsonValue, type AttributeSchema, type JsonValue } from "./content-schema.js"
import { contentProjections, createContent, projectRegisteredBlock, validateData, type ContentType, type DataSchema, type InputOf, type OutputOf } from "./content-registry.js"
import type { ComponentDefinition } from "./components.js"
import { DocsError, type Collection, type Template } from "./model.js"
import type { SourceCollection } from "./authoring.js"
import type { ContentProvider } from "./providers.js"
import { describeOperations, type Operation } from "./operations.js"
import type { Contract } from "./contracts.js"

export { defineContentType, createContent, content } from "./content-registry.js"

interface EntityDefinition<N extends string = string, S extends DataSchema = DataSchema> { name: N; version: number; schema: S; migrations?: AttributeSchema["migrations"] }
export function defineEntityType<const N extends string, S extends DataSchema>(definition: EntityDefinition<N, S>) { return definition }
/** Validate and migrate published wire data on a copy before returning its typed view. */
export function readEntityData<S extends DataSchema>(type: EntityDefinition<string, S>, data: unknown, version: number): OutputOf<S> {
  if (!isJsonValue(data)) throw new DocsError("DOCS_ENTITY_SCHEMA", `Expected portable JSON for ${type.name}.`)
  const attrs = extensionAttributes({ name: type.name, attrs: data, version }, { version: type.version, validate: isJsonValue, migrations: type.migrations })
  return validateData(type.schema, attrs, type.name)
}

export interface RelationDefinition {
  name: `${string}/${string}`
  from: string
  to: string
  context: "compatible" | "explicit"
  impact: "none" | "dependants"
  ordered?: boolean
  cardinality?: "one" | "many"
}
export function defineRelationType<const R extends RelationDefinition>(relation: R) { return relation }

export interface Extension {
  id: string
  version: string
  extends?: readonly Extension[]
  requires?: Readonly<Record<string, string>>
  dimensions?: ReadingPreferences
  operations?: readonly Operation<any, any, any>[]
  contentTypes?: readonly ContentType[]
  entityTypes?: readonly EntityDefinition[]
  relations?: readonly RelationDefinition[]
  components?: readonly ComponentDefinition<any>[]
  providers?: readonly ContentProvider[]
  collections?: readonly (Collection<any> | SourceCollection<any>)[]
  templates?: readonly Template<any>[]
  contracts?: readonly Contract[]
}
export function defineExtension<const E extends Extension>(extension: E): E { return extension }

/** Select optional capabilities explicitly while retaining identity and dependency declarations. */
export function selectExtension<const E extends Extension, const K extends Exclude<keyof E, "id" | "version" | "requires" | "extends">>(extension: E, keys: readonly K[]): Pick<E, K | "id" | "version"> & Pick<E, Extract<keyof E, "extends" | "requires">> {
  const { id, version, extends: parents, requires } = extension
  return Object.assign({ id, version, extends: parents, requires }, Object.fromEntries(keys.map(key => [key, extension[key]]))) as Pick<E, K | "id" | "version"> & Pick<E, Extract<keyof E, "extends" | "requires">>
}

export function configureExtension<S extends DataSchema, E extends Extension>(schema: S, configure: (options: OutputOf<S>) => E) {
  return (options: InputOf<S>) => configure(validateData(schema, options, "extension options"))
}

type Dependencies<E> = E extends { extends: readonly (infer D)[] } ? E | Dependencies<D> : E
type Declarations<E, K extends string> = E extends Record<K, readonly (infer D)[]> ? D : never
type Registered<E, K extends string> = Declarations<Dependencies<E>, K>
type Dimensions<E> = E extends { dimensions: infer D extends ReadingPreferences } ? D : never
type DimensionKeys<D> = D extends unknown ? keyof D : never
type RegisteredDimensions<D> = { readonly [K in DimensionKeys<D>]: Extract<D, Record<K, unknown>>[K] }
type ContextChoices<D extends ReadingPreferences> = { [K in keyof D]?: D[K]["values"][number] }
type EntityBuilder<D extends EntityDefinition> = {
  ref(path: string): { entity: `${D["name"]}:${string}` }
  fact(path: string, data: InputOf<D["schema"]>, metadata: Pick<EntityInput, "provenance" | "context" | "relations">): EntityInput<InputOf<D["schema"]>>
}
type EntityBuilders<D extends EntityDefinition> = { [E in D as E["name"]]: EntityBuilder<E> }
type DataOfRef<D, Ref> = D extends EntityDefinition<infer N, infer S> ? Ref extends `${N}:${string}` ? OutputOf<S> : never : never
type Resolve = (id: string, context: Context) => Resolution<EntityVariant> | Promise<Resolution<EntityVariant>>

/** Resolve trusted producer definitions without installing anything or importing a UI/runtime adapter. */
export function createRegistry<const E extends readonly Extension[]>({ extensions }: { extensions: E }) {
  const definitions = new Map<string, Extension>()
  const fail = (message: string): never => { throw new DocsError("DOCS_EXTENSION_CONFLICT", message) }
  function collect(extension: Extension) {
    if (!/^[a-z][a-z0-9./-]*$/.test(extension.id) || !extension.version?.trim()) fail("Expected a stable extension ID and version.")
    const existing = definitions.get(extension.id)
    if (existing) {
      if (existing !== extension) fail(`Conflicting definitions of extension ${extension.id}.`)
      return
    }
    definitions.set(extension.id, extension)
    extension.extends?.forEach(collect)
  }
  extensions.forEach(collect)
  const visiting = new Set<string>()
  const installed = new Map<string, Extension>()
  function visit(extension: Extension) {
    if (visiting.has(extension.id)) fail(`Extension cycle through ${extension.id}.`)
    if (installed.has(extension.id)) return
    visiting.add(extension.id)
    extension.extends?.forEach(visit)
    for (const [id, version] of Object.entries(extension.requires ?? {}).sort(([a], [b]) => a < b ? -1 : 1)) {
      const dependency = definitions.get(id)
      if (!dependency || dependency.version !== version) throw new DocsError("DOCS_EXTENSION_CONFLICT", `${extension.id} requires ${id} at ${version}.`)
      visit(dependency)
    }
    visiting.delete(extension.id)
    installed.set(extension.id, extension)
  }
  extensions.forEach(visit)
  const ordered = [...installed.values()]
  const dimensions = Object.create(null) as Record<string, ReadingPreferences[string]>
  const operations = ordered.flatMap(e => e.operations ?? [])
  if (new Set(operations.map(o => o.id)).size !== operations.length) fail("Duplicate extension operation ID.")
  for (const extension of ordered) for (const [name, choice] of Object.entries(extension.dimensions ?? {})) {
    if (Object.hasOwn(dimensions, name)) fail(`Conflicting extension dimension ${name}.`)
    dimensions[name] = choice
  }
  defineContext(dimensions)
  const types = ordered.flatMap(e => e.contentTypes ?? [])
  type Content = Extract<Registered<E[number], "contentTypes">, ContentType>
  type Entity = Extract<Registered<E[number], "entityTypes">, EntityDefinition>
  type Choices = RegisteredDimensions<Dimensions<Dependencies<E[number]>>>
  const content = createContent({ extensions: types as Content[] })
  const projections = contentProjections(types)
  const entities = new Map<string, EntityDefinition>()
  const entityBuilders: Record<string, EntityBuilder<EntityDefinition>> = Object.create(null)
  for (const type of ordered.flatMap(e => e.entityTypes ?? [])) {
    if (entities.has(type.name) || !/^[a-z][a-z0-9-]*$/.test(type.name) || !Number.isSafeInteger(type.version) || type.version < 1) fail(`Invalid or duplicate entity type ${type.name}.`)
    entities.set(type.name, type)
    const ref = (path: string) => {
      const id = `${type.name}:${path}` as const
      if (!isEntityId(id)) throw new DocsError("DOCS_ENTITY_INVALID_ID", `Invalid entity ID ${id}.`)
      return { entity: id }
    }
    entityBuilders[type.name] = { ref, fact(path, data, metadata) {
      readEntityData(type, data, type.version)
      return { ...metadata, id: ref(path).entity, type: type.name, schemaVersion: type.version, data }
    } }
  }
  const relations = new Map<string, RelationDefinition>()
  for (const relation of ordered.flatMap(e => e.relations ?? [])) {
    if (!/^[a-z][a-z0-9.-]*\/[a-z][a-z0-9-]*$/.test(relation.name) || relations.has(relation.name)
      || !/^[a-z][a-z0-9-]*$/.test(relation.from) || !/^[a-z][a-z0-9-]*$/.test(relation.to)
      || relation.context === "explicit" && relation.impact === "dependants"
      || !["compatible", "explicit"].includes(relation.context) || !["none", "dependants"].includes(relation.impact))
      fail(`Invalid or duplicate relation type ${relation.name}.`)
    relations.set(relation.name, relation)
  }
  const components = ordered.flatMap(e => e.components ?? [])
  for (const type of types) {
    if (!type.mdx) continue
    components.push({ name: type.mdx, contentType: type.id, schema: type.schema, projection: { semantic({ props, children }) {
      if (type.kind === "inline") {
        const body = children[0]
        if (children.length !== 1 || body?.type !== "paragraph") throw new DocsError("DOCS_COMPONENT_PROJECTION", `${type.id} requires inline children.`)
        return [{ type: "paragraph", children: [{ ...type.project(props), children: body.children }] }]
      }
      if (!isJsonValue(props)) throw new DocsError("DOCS_EXTENSION_SCHEMA", `Expected portable attributes for ${type.id}.`)
      return projectRegisteredBlock(type, props, children)
    } } })
  }
  type R = Extract<Registered<E[number], "relations">, RelationDefinition>
  const relation = <Name extends R["name"]>(name: Name, from: { entity: `${Extract<R, { name: Name }>["from"]}:${string}` },
    to: { entity: `${Extract<R, { name: Name }>["to"]}:${string}` }, options: Pick<import("@docs-sdk-dev/reader").RelationContribution, "provenance" | "order" | "sourceContext" | "targetContext">) => {
    const definition = relations.get(name)
    if (!definition || !from.entity.startsWith(definition.from + ":") || !to.entity.startsWith(definition.to + ":"))
      throw new DocsError("DOCS_RELATION_UNKNOWN", `Invalid endpoints for ${name}.`)
    return { ...options, type: name, source: from.entity, target: to.entity }
  }
  const descriptor = ordered.map(e => ({
    id: e.id, version: e.version, dependencies: [...new Set([...(e.extends ?? []).map(d => d.id), ...Object.keys(e.requires ?? {}).sort()])], ...(e.requires && { requires: e.requires }),
    components: (e.components ?? []).map(c => c.name),
    contentTypes: (e.contentTypes ?? []).map(({ id, name, version, kind, schema, mdx }) => ({ id, name, version, kind, ...(mdx && { mdx }), ...(schema.jsonSchema !== undefined && { schema: schema.jsonSchema as JsonValue }) })),
    entityTypes: (e.entityTypes ?? []).map(({ name, version, schema }) => ({ name, version, ...(schema.jsonSchema !== undefined && { schema: schema.jsonSchema as JsonValue }) })),
    relations: (e.relations ?? []).map(({ name, from, to, context, impact, cardinality, ordered }) => ({ name, from, to, context, impact, cardinality, ordered })),
    dimensions: e.dimensions, operations: describeOperations(e.operations ?? []),
    providers: (e.providers ?? []).map(p => p.id), collections: (e.collections ?? []).map(c => c.id),
    templates: (e.templates ?? []).map(t => t.id), contracts: (e.contracts ?? []).map(c => c.id),
  }))
  return {
    descriptor, content, projections, components, ordered, entities, relations, relation, dimensions: dimensions as Choices,
    context(request: ContextChoices<Choices> = {}): ContextChoices<Choices> {
      for (const key of Object.keys(request)) if (!Object.hasOwn(dimensions, key))
        throw new DocsError("DOCS_CONTEXT_INVALID", `Unknown registered reading choice ${key}.`)
      return readingContext(dimensions, request as Context) as ContextChoices<Choices>
    },
    operations: operations as Extract<Registered<E[number], "operations">, Operation<any, any, any>>[], entity: entityBuilders as EntityBuilders<Entity>,
    async read<const Id extends `${Entity["name"]}:${string}`>(reader: { resolve: Resolve }, ref: { entity: Id }, context: Context = {}): Promise<Resolution<EntityVariant<DataOfRef<Entity, Id>>>> {
      const type = entities.get(ref.entity.split(":")[0]!)
      if (!type) throw new DocsError("DOCS_EXTENSION_UNKNOWN", `Unregistered entity ${ref.entity}.`)
      const result = await reader.resolve(ref.entity, context)
      return result.status === "exact" ? { status: "exact", value: { ...result.value, data: readEntityData(type, result.value.data, result.value.schemaVersion ?? 1) } } : result
    },
  }
}
