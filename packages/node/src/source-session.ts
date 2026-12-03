import type { CachedSource, SourceReuse } from "./source-cache.js"
import { createHash } from "node:crypto"
import { matchesFields, type FieldSelection } from "@docs-sdk-dev/reader/collection"
import { posix } from "node:path"
import {
  documentDimensions,
  createExtractionSession,
  isProviderAssetPath,
  canonicalJson,
  DocsError,
  type EntityInput,
  type PageInput,
  type ReadSource,
} from "@docs-sdk-dev/core"
import {
  sourceDocumentAccess,
  type SourceCollection,
  type SourceContext,
  type SourceInstance,
  type SourceRecord,
} from "@docs-sdk-dev/core/authoring"
import { accessRules, type AccessRules } from "@docs-sdk-dev/core/access"
import { type AccessOrigin } from "@docs-sdk-dev/core"

/** Producer-side evidence, excluding raw record values and credential values. */
export interface SourceLoadReceipt {
  adapter: string
  scope: string
  consumers: string[]
  reads: { path: string; revision: string }[]
  missing: string[]
  globs: { pattern: string; exclude: readonly string[]; members: readonly string[] }[]
  selectionRevision?: string
  accessRevision?: string
  provider?: import("@docs-sdk-dev/core").ProviderReceipt
  providers?: string[]
  fileInventoryRevision?: string
  records: { id: string; context: Record<string, string>; revision: string }[]
}
const inputMetadata = (file: Awaited<ReturnType<ReadSource>>) =>
  canonicalJson([!!file.bytes, file.git ?? null])
const fingerprint = (value: unknown) =>
  createHash("sha256").update(canonicalJson(value)).digest("hex")

function portableData(
  value: unknown,
  allowUndefined = false,
  ancestors = new Set<object>(),
): boolean {
  if (value === undefined) return allowUndefined
  if (value === null || typeof value === "string" || typeof value === "boolean") return true
  if (typeof value === "number") return Number.isFinite(value)
  if (typeof value !== "object" || ancestors.has(value)) return false
  if (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    return false
  if (Array.isArray(value) && Object.keys(value).length !== value.length) return false
  ancestors.add(value)
  const valid = Reflect.ownKeys(value).every((key) => {
    if (key === "length" && Array.isArray(value)) return true
    const property = Object.getOwnPropertyDescriptor(value, key)!
    return (
      typeof key === "string" &&
      property.enumerable &&
      "value" in property &&
      portableData(property.value, allowUndefined, ancestors)
    )
  })
  ancestors.delete(value)
  return valid
}

function containsSecret(
  value: unknown,
  secrets: ReadonlySet<string>,
  seen = new Set<object>(),
): boolean {
  if (typeof value === "string") return [...secrets].some((secret) => value.includes(secret))
  if (!value || typeof value !== "object" || seen.has(value)) return false
  if (ArrayBuffer.isView(value)) {
    const bytes = Buffer.from(value.buffer, value.byteOffset, value.byteLength)
    return [...secrets].some((secret) => bytes.includes(secret))
  }
  seen.add(value)
  return Object.entries(Object.getOwnPropertyDescriptors(value)).some(
    ([key, property]) =>
      containsSecret(key, secrets, seen) ||
      ("value" in property && containsSecret(property.value, secrets, seen)),
  )
}

/** One capture and one project authority. Distinct configured instances have independent results. */
export function sourceSession(
  read: ReadSource,
  files: readonly string[],
  readDeclaration?: SourceContext["readDeclaration"],
  collections: readonly SourceCollection<any>[] = [],
  observe = false,
  reuse?: SourceReuse,
  extraction = createExtractionSession(read),
  readModule?: SourceContext["readMetadataModule"],
) {
  read = extraction.read
  const declarations = new Map<string, ReturnType<NonNullable<SourceContext["readDeclaration"]>>>()
  const declaration =
    readDeclaration &&
    ((path: string) => {
      if (!declarations.has(path)) declarations.set(path, readDeclaration(path))
      return declarations.get(path)
    })
  const receipts: SourceLoadReceipt[] = []
  type Loaded = { scope: string; records: Promise<readonly SourceRecord<any>[]> }
  const results = new Map<SourceInstance<any>, Map<string, Loaded>>()
  const dependencies = new Map<SourceInstance<any>, Set<SourceInstance<any>>>()
  function dependsOn(
    source: SourceInstance<any>,
    target: SourceInstance<any>,
    visited = new Set<SourceInstance<any>>(),
  ): boolean {
    if (source === target) return true
    if (visited.has(source)) return false
    visited.add(source)
    return [...(dependencies.get(source) ?? [])].some((child) => dependsOn(child, target, visited))
  }
  const fileSet = new Set(files)
  const placements = new Map<SourceInstance<any>, string[]>()
  const scopes = new Map<SourceInstance<any>, Set<string>>()
  const protectedCollections = new Map<
    SourceInstance<any>,
    { collection: SourceCollection<any>; origin: AccessOrigin }[]
  >()
  for (const collection of collections) {
    const rules = accessRules(collection.access, collection.source ?? collection.id)
    for (const [index, source] of (typeof collection.from === "function"
      ? [collection.from]
      : collection.from
    ).entries()) {
      const ids = placements.get(source) ?? []
      ids.push(collection.id + "#" + index)
      placements.set(source, ids)
      const values = scopes.get(source) ?? new Set()
      values.add(collection.scope ?? collection.id)
      scopes.set(source, values)
      if (rules.length) {
        const linked = protectedCollections.get(source) ?? []
        linked.push({
          collection,
          origin: {
            resource: {
              kind: "collection",
              id: collection.id,
              scope: collection.scope ?? collection.id,
            },
            rules,
          },
        })
        protectedCollections.set(source, linked)
      }
    }
  }
  function collectionOrigins(source: SourceInstance<any>, record: SourceRecord<any>) {
    return (
      protectedCollections
        .get(source)
        ?.flatMap(({ collection, origin }) =>
          !collection.where ||
          (typeof collection.where === "function"
            ? collection.where(record.data)
            : matchesFields(record.data, collection.where))
            ? [origin]
            : [],
        ) ?? []
    )
  }
  function ownRules(record: SourceRecord<any>, source: string): AccessRules {
    return [
      ...(record.inheritedAccess ?? []),
      ...accessRules(record.access, source),
      ...accessRules(record.editionAccess, source),
      ...Object.values(record.sectionAccess ?? {}).flatMap((rule) => accessRules(rule, source)),
      ...(record.document ? sourceDocumentAccess(record.document) : []),
    ]
  }
  function load(source: SourceInstance<any>, scope: string, selection?: FieldSelection) {
    const key = canonicalJson(selection ?? null)
    const queries = results.get(source) ?? new Map<string, Loaded>()
    results.set(source, queries)
    const existing = queries.get(key)
    if (existing) return existing
    const children = dependencies.get(source) ?? new Set<SourceInstance<any>>()
    dependencies.set(source, children)
    const policy = source.cache
    const cacheKey =
      reuse &&
      policy?.inputs === "context" &&
      typeof policy.version === "string" &&
      policy.version &&
      source.sourceId &&
      (!("options" in policy) || portableData(policy.options))
        ? fingerprint([
            reuse.hostRevision,
            extraction.accessRevision ?? null,
            source.sourceId,
            policy.version,
            policy.permissions ?? null,
            "options" in policy ? [policy.options] : [],
            scope,
            placements.get(source) ?? [],
            selection ?? null,
            !!readDeclaration,
          ])
        : undefined
    const track = observe || !!cacheKey
    const declared = new Map<string, string | undefined>()
    let reliable = true
    const secrets = new Set<string>()
    const metadata = new Map<string, string>()
    const providerInputs = new Map<string, string>()
    const inheritedOrigins: AccessOrigin[] = []
    function providerRevision(id: string) {
      const provider = extraction.providers.get(id)
      if (!provider?.captured || !portableData(provider.facts, true)) return undefined
      return fingerprint([
        provider.receipt.id,
        provider.receipt.revision,
        provider.receipt.inputs,
        provider.facts,
      ])
    }
    const observed = new Map<string, string>(),
      missing = new Set<string>()
    const globs = new Map<string, SourceLoadReceipt["globs"][number]>()
    const receipt: SourceLoadReceipt = {
      ...(extraction.accessRevision && { accessRevision: extraction.accessRevision }),
      adapter: source.sourceId ?? scope,
      scope,
      ...(selection && { selectionRevision: fingerprint(selection) }),
      consumers: [...(scopes.get(source) ?? [])].sort(),
      reads: [],
      missing: [],
      globs: [],
      records: [],
    }
    if (observe) receipts.push(receipt)
    const captureRead: ReadSource = async (path) => {
      let value: Awaited<ReturnType<ReadSource>>
      try {
        value = await read(path)
      } catch (error) {
        if (
          !fileSet.has(path) &&
          error instanceof DocsError &&
          error.code === "DOCS_SOURCE_MISSING"
        )
          missing.add(path)
        else reliable = false
        throw error
      }
      observed.set(path, value.revision)
      metadata.set(path, inputMetadata(value))
      return value
    }
    const context: SourceContext = {
      scope,
      selection,
      readSecret(reference) {
        reliable = false
        const name = reference?.environment
        if (typeof name !== "string" || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name))
          throw new DocsError("DOCS_SOURCE_SECRET", "Expected a typed environment reference.")
        const value = process.env[name]
        if (!value)
          throw new DocsError(
            "DOCS_SOURCE_SECRET_MISSING",
            "Set the producer environment variable " + name + ".",
          )
        secrets.add(value)
        return value
      },
      signal: read.signal,
      read: track ? extraction.reader(captureRead) : read,
      readMetadataModule:
        readModule &&
        (async (path) => {
          await context.read(path)
          return readModule(path)
        }),
      get files() {
        if (track) receipt.fileInventoryRevision ??= fingerprint(files)
        return files
      },
      readDeclaration: !track
        ? declaration
        : declaration &&
          ((path) => {
            try {
              const value = declaration(path)
              declared.set(path, value?.revision)
              return value
            } catch (error) {
              reliable = false
              throw error
            }
          }),
      readProvider(id) {
        const resolved = extraction.providers.get(id)
        if (!resolved)
          throw new DocsError("DOCS_SOURCE_MISSING", "Unknown registered provider: " + id, {
            source: id,
          })
        if (track) {
          const revision = providerRevision(id)
          if (revision) providerInputs.set(id, revision)
          else reliable = false // A per-run producer cannot attest that its external input set was complete.
        }
        if (observe) {
          receipt.providers = [...new Set([...(receipt.providers ?? []), id])].sort()
        }
        for (const fact of resolved.facts)
          if (fact.access?.length)
            inheritedOrigins.push({
              resource: { kind: "fact", id: fact.id, context: fact.context ?? {} },
              rules: fact.access,
            })
        return structuredClone(resolved.facts)
      },
      async resolveSource(child) {
        if (dependsOn(child, source))
          throw new DocsError(
            "DOCS_SOURCE_CYCLE",
            "Source dependency cycle from " +
              (source.sourceId ?? scope) +
              " to " +
              (child.sourceId ?? scope) +
              ".",
            { source: source.sourceId ?? scope },
          )
        children.add(child)
        const upstream = load(child, child.sourceId ?? scope)
        const records = await upstream.records
        for (const record of records) {
          inheritedOrigins.push(
            ...collectionOrigins(child, record),
            ...(record.accessOrigins ?? []),
            ...(record.document?.accessOrigins ?? []),
          )
          const rules = ownRules(record, record.source ?? upstream.scope)
          if (rules.length)
            inheritedOrigins.push({
              resource: {
                kind: "fact",
                id: "record:" + upstream.scope + "/" + record.id,
                context: record.dimensions ?? {},
              },
              rules,
            })
        }
        return records
      },
      glob(pattern, options) {
        const exclude = options?.exclude ?? []
        const members = files
          .filter(
            (path) =>
              posix.matchesGlob(path, pattern) &&
              !exclude.some((rule) => posix.matchesGlob(path, rule)),
          )
          .sort()
        if (track)
          globs.set(canonicalJson([pattern, exclude]), { pattern, exclude, members: [...members] })
        return members
      },
      async stat(path) {
        if (fileSet.has(path)) return { revision: (await context.read(path)).revision }
        if (track) missing.add(path)
        return undefined
      },
    }
    async function valid(entry: CachedSource) {
      if (entry.files && entry.files !== fingerprint(files)) return false
      for (const path of entry.missing) if (fileSet.has(path)) return false
      for (const [path, revision] of entry.reads) {
        if (!fileSet.has(path)) return false
        const file = await read(path)
        if (file.revision !== revision || inputMetadata(file) !== entry.inputMetadata.get(path))
          return false
      }
      for (const [id, revision] of entry.providerInputs ?? [])
        if (providerRevision(id) !== revision) return false
      for (const [path, revision] of entry.declarations)
        if (declaration?.(path)?.revision !== revision) return false
      for (const { pattern, exclude, members } of entry.globs) {
        const current = context.glob(pattern, { exclude })
        if (current.length !== members.length || current.some((path, i) => path !== members[i]))
          return false
      }
      return true
    }
    const result = {
      scope,
      records: Promise.resolve().then(async () => {
        let cached: CachedSource | undefined
        const records = await extraction.run(
          source,
          canonicalJson([scope, selection ?? null]),
          async () => {
            cached = cacheKey ? reuse!.cache.get(cacheKey) : undefined
            if (cached) {
              try {
                if (!(await valid(cached))) cached = undefined
              } catch {
                cached = undefined
              }
            }
            return cached && structuredClone(cached.records)
          },
          async () => {
            const records = await Promise.resolve()
              .then(() => source(context))
              .catch((error: unknown) => {
                if (!secrets.size) throw error
                throw new DocsError(
                  "DOCS_SOURCE_SECRET",
                  "A credentialed source failed. Check its credentials and provider connection.",
                )
              })
            if (secrets.size && containsSecret(records, secrets))
              throw new DocsError(
                "DOCS_SOURCE_SECRET",
                "A source returned a credential in its content or assets.",
              )
            if (!inheritedOrigins.length) return records
            const origins = [
              ...new Map(
                inheritedOrigins.map((origin) => [canonicalJson(origin), origin]),
              ).values(),
            ]
            return records.map((record) => ({
              ...record,
              accessOrigins: [...(record.accessOrigins ?? []), ...origins],
            }))
          },
        )
        if (!track) return records
        // Nested loads validate their own inputs. Re-run the parent join so changed child records always flow through.
        if (!cached && cacheKey && reliable && !children.size && portableData(records, true)) {
          try {
            cached = {
              records: structuredClone(records),
              reads: observed,
              inputMetadata: metadata,
              missing,
              declarations: declared,
              providerInputs,
              globs: [...globs.values()],
              files: receipt.fileInventoryRevision,
            }
            reuse!.cache.save(cacheKey, cached, false)
          } catch {
            /* A non-cloneable result stays local to this snapshot. */
          }
        } else if (cached) reuse!.cache.save(cacheKey!, cached, true)
        if (observe) {
          const reads = new Map(cached?.reads ?? observed),
            absent = new Set(cached?.missing ?? missing)
          for (const [path, revision] of cached?.declarations ?? declared) {
            if (revision === undefined) absent.add(path)
            else reads.set(path, revision)
          }
          const providers = [
            ...new Set([
              ...(receipt.providers ?? []),
              ...(cached?.providerInputs ?? providerInputs).keys(),
            ]),
          ].sort()
          if (providers.length) {
            receipt.providers = providers
            for (const id of providers)
              for (const input of extraction.providers.get(id)!.receipt.inputs)
                reads.set(input.source, input.revision)
          }
          receipt.reads = [...reads.keys()]
            .sort()
            .map((path) => ({ path, revision: reads.get(path)! }))
          receipt.missing = [...absent].sort()
          receipt.globs = [...(cached?.globs ?? globs.values())].sort((a, b) =>
            canonicalJson([a.pattern, a.exclude]).localeCompare(
              canonicalJson([b.pattern, b.exclude]),
            ),
          )
          if (cached?.files) receipt.fileInventoryRevision = cached.files
          receipt.records = records.map((record) => ({
            id: record.id,
            context: record.dimensions ?? {},
            revision: fingerprint(
              record.assets?.length
                ? {
                    ...record,
                    assets: record.assets.map((asset) => ({
                      path: asset.path,
                      ...(asset.access !== undefined && { access: asset.access }),
                      revision: createHash("sha256").update(asset.bytes).digest("hex"),
                    })),
                  }
                : record,
            ),
          }))
        }
        return records
      }),
    }
    queries.set(key, result)
    return result
  }
  async function select(collection: SourceCollection<any>) {
    const scope = collection.scope ?? collection.id
    const sources = typeof collection.from === "function" ? [collection.from] : collection.from
    const groups = await Promise.all(
      sources.map(async (source) => {
        const placementScopes = scopes.get(source)
        const sourceScope =
          placementScopes && placementScopes.size > 1
            ? (source.sourceId ?? [...placementScopes].sort()[0]!)
            : scope
        // Differently filtered placements share one complete extraction. Nested dependencies always request all records.
        const terms = collection.where
        const push =
          source.acceptsSelection &&
          placements.get(source)?.length === 1 &&
          terms &&
          typeof terms === "object" &&
          Object.values(terms).every(
            (value) => value === null || ["string", "number", "boolean"].includes(typeof value),
          )
        const loaded = load(source, sourceScope, push ? (terms as FieldSelection) : undefined)
        return (await loaded.records).map((record) => {
          const document = record.document
          const origins = [...(record.accessOrigins ?? []), ...collectionOrigins(source, record)]
          const inherited =
            collection.template && document
              ? [...(record.inheritedAccess ?? []), ...sourceDocumentAccess(document)]
              : record.inheritedAccess
          const placed = {
            ...record,
            originScope: loaded.scope,
            ...(origins.length && { accessOrigins: origins }),
            ...(inherited?.length && { inheritedAccess: inherited }),
          }
          return document
            ? {
                ...placed,
                document: {
                  ...document,
                  scope:
                    document.scope === loaded.scope
                      ? scope
                      : document.scope.startsWith(loaded.scope + "/")
                        ? scope + document.scope.slice(loaded.scope.length)
                        : document.scope,
                },
              }
            : placed
        })
      }),
    )
    const seen = new Set<string>()
    const records = groups.flat().filter((record) => {
      const where = collection.where
      return (
        !where ||
        (typeof where === "function" ? where(record.data) : matchesFields(record.data, where))
      )
    })
    for (const record of records) {
      const key = canonicalJson([
        record.document?.scope ?? scope,
        record.id,
        record.dimensions ?? {},
      ])
      if (seen.has(key))
        throw new DocsError("DOCS_SOURCE_CONFLICT", "Duplicate source record: " + key, {
          source: record.source ?? collection.id,
        })
      seen.add(key)
    }
    const sort = collection.sortBy
    if (sort)
      records.sort((a, b) => {
        const left = a.data?.[sort],
          right = b.data?.[sort]
        if (typeof left !== typeof right || (typeof left !== "string" && typeof left !== "number"))
          throw new DocsError(
            "DOCS_SOURCE_INVALID",
            "Sort field must contain comparable strings or numbers.",
            { source: collection.id, field: sort },
          )
        return left < right ? -1 : left > right ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
      })
    return records
  }
  function recordRules(record: SourceRecord<any>, source: string): AccessRules {
    return [
      ...ownRules(record, source),
      ...(record.accessOrigins?.flatMap((origin) => origin.rules) ?? []),
      ...(record.document?.accessOrigins?.flatMap((origin) => origin.rules) ?? []),
    ]
  }
  async function collect(
    collections: readonly SourceCollection<any>[],
    publishMembership = true,
    selectRecord?: (record: SourceRecord<any>) => boolean,
  ) {
    const pages: PageInput[] = [],
      entities: EntityInput[] = []
    const assets = new Map<string, Uint8Array>()
    const assetAccess = new Map<string, AccessRules>()
    for (const collection of collections) {
      const members = new Map<
        string,
        { type: "contains"; target: string; context?: Record<string, string>; order: number }
      >()
      const all = await select(collection)
      const selected = selectRecord ? all.filter(selectRecord) : all
      for (const record of selected) {
        const source = record.source ?? collection.source ?? collection.id
        const rules = recordRules(record, source)
        if (record.document && !collection.template) {
          const page = record.document
          const declarations =
            record.dimensionDefinitions && record.dimensionDefinitions !== page.dimensionDefinitions
              ? documentDimensions(
                  page.scope,
                  { id: page.id, dimensionDefinitions: record.dimensionDefinitions },
                  record.source ?? collection.source ?? page.file,
                )
              : []
          const inherited = [
            ...(page.inheritedAccess ?? []),
            ...(record.inheritedAccess ?? []),
            ...accessRules(record.access, source),
            ...accessRules(record.editionAccess, source),
          ]
          const accessOrigins = [...(page.accessOrigins ?? []), ...(record.accessOrigins ?? [])]
          pages.push({
            ...page,
            ...(declarations.length && {
              dimensionDeclarations: [...(page.dimensionDeclarations ?? []), ...declarations],
            }),
            ...(inherited.length && { inheritedAccess: inherited }),
            ...(accessOrigins.length && { accessOrigins }),
          })
        }
        for (const asset of record.assets ?? []) {
          if (!isProviderAssetPath(asset.path) || !(asset.bytes instanceof Uint8Array))
            throw new DocsError("DOCS_SOURCE_ASSET", "Expected a relative asset path and bytes.", {
              source: collection.id,
            })
          const existing = assets.get(asset.path)
          if (existing && !Buffer.from(existing).equals(asset.bytes))
            throw new DocsError("DOCS_SOURCE_ASSET", "Conflicting source asset " + asset.path, {
              source: collection.id,
            })
          assets.set(asset.path, asset.bytes)
          const access = [
            ...(assetAccess.get(asset.path) ?? []),
            ...rules,
            ...accessRules(asset.access, asset.path),
          ]
          if (access.length) assetAccess.set(asset.path, access)
        }
        const contributed = (record.entities ?? []).map((fact) =>
          rules.length ? { ...fact, access: [...(fact.access ?? []), ...rules] } : fact,
        )
        if (contributed.length) entities.push(...contributed)
        else if (!record.document && "data" in record) {
          const path = record.source ?? collection.source
          const fact: EntityInput = {
            id: "record:" + record.originScope + "/" + record.id,
            type: "record",
            context: record.dimensions,
            data: record.data,
            ...(rules.length && { access: rules }),
            provenance: [
              ...(path ? [{ source: path, revision: (await read(path)).revision }] : []),
              ...(record.provenance ?? []),
            ],
          }
          entities.push(fact)
          contributed.push(fact)
        }
        for (const fact of contributed) {
          const key = canonicalJson([fact.id, fact.context ?? {}])
          if (!members.has(key))
            members.set(key, {
              type: "contains",
              target: fact.id,
              context: fact.context,
              order: members.size,
            })
        }
      }
      if (publishMembership && (members.size || !selected.length))
        entities.push({
          id: "catalog:" + collection.id,
          type: "catalog",
          data: { collection: collection.id },
          ...(collection.access !== undefined && {
            access: accessRules(collection.access, collection.source ?? collection.id),
          }),
          provenance: [{ source: collection.source ?? "docs.config.ts" }],
          relations: [...members.values()],
        })
    }
    return { pages, entities, assets, assetAccess }
  }
  return { select, collect, receipts, recordRules }
}
