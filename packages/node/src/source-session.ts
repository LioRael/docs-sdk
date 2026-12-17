import { sourceOutputKinds } from "@docs-sdk-dev/reader"
import type { CachedSource, SourceReuse } from "./source-cache.js"
import { createHash } from "node:crypto"
import { matchesFields, type FieldSelection } from "@docs-sdk-dev/reader/collection"
import { posix } from "node:path"
import {
  documentDimensions,
  factPayload,
  variantId,
  type RelationContribution,
  createExtractionSession,
  isSourceAssetPath,
  canonicalJson,
  DocsError,
  type EntityInput,
  type PageInput,
  type ReadSource,
} from "@docs-sdk-dev/core"
import { type SourceCollection } from "@docs-sdk-dev/core/authoring"
import {
  isSource,
  sourceDocumentAccess,
  type SourceContext,
  type SourceInstance,
  type SourceRecord,
  type SourceOutput,
  type SourceReceipt,
} from "@docs-sdk-dev/core/sources"
import { accessRules, type AccessRules } from "@docs-sdk-dev/core/access"
import { type AccessOrigin } from "@docs-sdk-dev/core"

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
  if (allowUndefined && value instanceof Uint8Array) return true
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
  snapshotRevisionWith?: SourceContext["snapshotRevisionWith"],
  generation?: SourceContext["generation"],
  includeDrafts = false,
) {
  function includeRecord(record: SourceRecord<unknown>) {
    return includeDrafts || (record.draft !== true && record.document?.draft !== true)
  }
  read = extraction.read
  const declarations = new Map<string, ReturnType<NonNullable<SourceContext["readDeclaration"]>>>()
  const declaration =
    readDeclaration &&
    ((path: string) => {
      if (!declarations.has(path)) declarations.set(path, readDeclaration(path))
      return declarations.get(path)
    })
  const receipts: SourceReceipt[] = []
  // Receipts with Source diagnostics, kept whether or not the session observes inputs.
  const reported: SourceReceipt[] = []
  type Loaded = {
    scope: string
    receipt: SourceReceipt
    output: Promise<SourceOutput<any>>
  }
  const registered = new Map<string, Set<SourceInstance<any>>>()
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
  function registerCollections(collections: readonly SourceCollection<any>[]) {
    for (const collection of collections) {
      const rules = accessRules(collection.access, collection.source ?? collection.id)
      for (const [index, source] of (isSource(collection.from)
        ? [collection.from]
        : collection.from
      ).entries()) {
        if (source.sourceId) {
          const instances = registered.get(source.sourceId) ?? new Set()
          instances.add(source)
          registered.set(source.sourceId, instances)
        }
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
  }
  registerCollections(collections)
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
  function load(
    source: SourceInstance<any>,
    scope: string,
    selection?: FieldSelection,
    explicitScope = false,
    routeParameters?: SourceContext["routeParameters"],
  ) {
    const key = canonicalJson([
      explicitScope ? scope : null,
      selection ?? null,
      routeParameters ?? null,
    ])
    const queries = results.get(source) ?? new Map<string, Loaded>()
    results.set(source, queries)
    const existing = queries.get(key)
    if (existing) return existing
    const children = dependencies.get(source) ?? new Set<SourceInstance<any>>()
    dependencies.set(source, children)
    const policy = source.cache
    const paths = source.inputs
      ?.map((input) => (typeof input === "string" ? input : input.path))
      .sort()
    const allowed = paths && new Set(paths)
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
            source.implementationRevision ?? null,
            paths ?? null,
            source.declaration ?? null,
            policy.version,
            policy.permissions ?? null,
            "options" in policy ? [policy.options] : [],
            scope,
            placements.get(source) ?? [],
            selection ?? null,
            routeParameters ?? null,
            !!readDeclaration,
          ])
        : undefined
    const track = observe || !!cacheKey || !!allowed
    const declared = new Map<string, string | undefined>()
    let reliable = true
    const secrets = new Set<string>()
    const metadata = new Map<string, string>()
    const inheritedOrigins: AccessOrigin[] = []
    const upstreamReceipts = new Map<SourceReceipt, string>()
    const upstreamInputs = new Map<string, NonNullable<CachedSource["upstream"]>[number]>()
    let verifiableUpstream = true
    const observed = new Map<string, string>(),
      missing = new Set<string>()
    const globs = new Map<string, SourceReceipt["globs"][number]>()
    const receipt: SourceReceipt = {
      ...(extraction.accessRevision && { accessRevision: extraction.accessRevision }),
      adapter: source.sourceId ?? scope,
      ...(source.declaration && { declaration: source.declaration }),
      ...(source.implementationRevision && {
        implementationRevision: source.implementationRevision,
      }),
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
      if (allowed && !allowed.has(path))
        throw new DocsError("DOCS_SOURCE_INPUT", "Undeclared source input.", { source: path })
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
      if (track) {
        observed.set(path, value.revision)
        metadata.set(path, inputMetadata(value))
      }
      return {
        get text() {
          return value.text
        },
        revision: value.revision,
        ...(value.git && { git: { ...value.git } }),
        ...(value.bytes && { bytes: () => new Uint8Array(value.bytes!()) }),
      }
    }
    const context: SourceContext = {
      scope,
      generation,
      selection,
      routeParameters,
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
      read: extraction.reader(captureRead),
      snapshotRevisionWith,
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
      memoizeDeclarations:
        reuse &&
        declaration &&
        (async (key, extract) => {
          const cacheKey = fingerprint([
            reuse.declarationScope ?? reuse.hostRevision,
            extraction.accessRevision ?? null,
            source.sourceId ?? scope,
            source.implementationRevision ?? null,
            policy?.version ?? null,
            policy?.permissions ?? null,
            scope,
            routeParameters ?? null,
            key,
          ])
          const read = context.readDeclaration!
          const persistentKey =
            reliable && policy?.inputs === "context" && policy.version
              ? fingerprint([reuse.hostRevision, cacheKey])
              : undefined
          const cached =
            reuse.cache.getDeclaration(cacheKey) ??
            (persistentKey ? await reuse.cache.loadDeclaration(persistentKey) : undefined)
          if (
            cached &&
            [...cached.inputs].every(([path, revision]) => read(path)?.revision === revision)
          ) {
            reuse.cache.saveDeclaration(cacheKey, cached)
            return structuredClone(cached.value) as Awaited<ReturnType<typeof extract>>
          }
          const inputs = new Map<string, string | undefined>()
          const value = await extract((path) => {
            const input = read(path)
            inputs.set(path, input?.revision)
            return input
          })
          if (portableData(value, true))
            reuse.cache.saveDeclaration(
              cacheKey,
              { value: structuredClone(value), inputs },
              reliable ? persistentKey : undefined,
            )
          return value
        }),
      async readSource(child, options) {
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
        const upstream = load(
          child,
          options?.scope ?? child.sourceId ?? scope,
          undefined,
          options?.scope !== undefined,
          routeParameters,
        )
        const output = await upstream.output
        const { records } = output
        const input = child.sourceId
        const known = input ? registered.get(input) : undefined
        if (
          !routeParameters &&
          input &&
          known?.size === 1 &&
          known.has(child) &&
          portableData(output, true)
        ) {
          const revision = fingerprint(output)
          const explicitScope = options?.scope !== undefined
          upstreamInputs.set(canonicalJson([input, upstream.scope, explicitScope]), {
            source: input,
            scope: upstream.scope,
            explicitScope,
            revision,
          })
          upstreamReceipts.set(upstream.receipt, revision)
        } else {
          verifiableUpstream = false
          upstreamReceipts.set(upstream.receipt, fingerprint(upstream.receipt))
        }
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
        for (const fact of output.facts ?? [])
          if (fact.access?.length)
            inheritedOrigins.push({
              resource: { kind: "fact", id: fact.id, context: fact.context ?? {} },
              rules: fact.access,
            })
        for (const asset of output.assets ?? []) {
          const rules = [...accessRules(asset.access, asset.path), ...(asset.inheritedAccess ?? [])]
          if (rules.length)
            inheritedOrigins.push({ resource: { kind: "asset", path: asset.path }, rules })
        }
        return portableData(output, true) ? structuredClone(output) : output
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
      for (const [path, revision] of entry.declarations)
        if (declaration?.(path)?.revision !== revision) return false
      for (const { pattern, exclude, members } of entry.globs) {
        const current = context.glob(pattern, { exclude })
        if (current.length !== members.length || current.some((path, i) => path !== members[i]))
          return false
      }
      const upstream = new Map<SourceReceipt, string>()
      for (const dependency of entry.upstream ?? []) {
        const candidates = registered.get(dependency.source)
        if (candidates?.size !== 1) return false
        const child = candidates.values().next().value!
        if (dependsOn(child, source)) return false
        children.add(child)
        const loaded = load(child, dependency.scope, undefined, dependency.explicitScope)
        const value = await loaded.output
        if (!portableData(value, true) || fingerprint(value) !== dependency.revision) return false
        upstream.set(loaded.receipt, dependency.revision)
      }
      for (const [receipt, revision] of upstream) upstreamReceipts.set(receipt, revision)
      return true
    }
    const result = {
      scope,
      receipt,
      output: Promise.resolve().then(async () => {
        let cached: CachedSource | undefined
        const output = await extraction.run(
          source,
          canonicalJson([scope, selection ?? null, routeParameters ?? null]),
          async () => {
            cached = cacheKey ? await reuse!.cache.get(cacheKey) : undefined
            if (cached) {
              try {
                if (!(await valid(cached))) cached = undefined
              } catch {
                cached = undefined
              }
            }
            return cached && structuredClone(cached.output)
          },
          async () => {
            const output = await Promise.resolve()
              .then(() => source.load(context))
              .catch((error: unknown) => {
                if (!secrets.size) throw error
                throw new DocsError(
                  "DOCS_SOURCE_SECRET",
                  "A credentialed source failed. Check its credentials and provider connection.",
                )
              })
            if (secrets.size && containsSecret(output, secrets))
              throw new DocsError(
                "DOCS_SOURCE_SECRET",
                "A source returned a credential in its content or assets.",
              )
            if (!inheritedOrigins.length) return output
            const origins = [
              ...new Map(
                inheritedOrigins.map((origin) => [canonicalJson(origin), origin]),
              ).values(),
            ]
            const inherited = origins.flatMap((origin) => origin.rules)
            return {
              ...output,
              records: output.records.map((record) => ({
                ...record,
                accessOrigins: [...(record.accessOrigins ?? []), ...origins],
              })),
              facts: output.facts?.map((fact) => ({
                ...fact,
                access: [...(fact.access ?? []), ...inherited],
              })),
              assets: output.assets?.map((asset) => ({
                ...asset,
                inheritedAccess: [...(asset.inheritedAccess ?? []), ...inherited],
              })),
            }
          },
        )
        const declaration = source.declaration
        if (declaration) {
          const { outputs, entityTypes } = declaration
          if (
            !Array.isArray(outputs) ||
            !outputs.length ||
            new Set(outputs).size !== outputs.length ||
            outputs.some((kind) => !sourceOutputKinds.includes(kind)) ||
            (entityTypes &&
              (!outputs.includes("facts") || new Set(entityTypes).size !== entityTypes.length))
          )
            throw new DocsError("DOCS_SOURCE_DECLARATION", "Invalid Source declaration.", {
              source: scope,
            })
          const emitted = sourceOutputKinds.find(
            (kind) =>
              !outputs.includes(kind) &&
              (output[kind]?.length ||
                (kind === "relations" && output.facts?.some((fact) => fact.relations?.length))),
          )
          if (
            emitted ||
            (entityTypes && output.facts?.some((fact) => !entityTypes.includes(fact.type)))
          )
            throw new DocsError(
              "DOCS_SOURCE_DECLARATION",
              "Source emitted data outside its declaration.",
              { source: scope },
            )
        }
        if (output.appliedWhere !== undefined) {
          if (
            !selection ||
            canonicalJson(output.appliedWhere) !== canonicalJson(selection) ||
            output.records.some((record) => !matchesFields(record.data, selection))
          )
            throw new DocsError(
              "DOCS_SOURCE_SELECTION",
              "Source reported a predicate outside the requested selection.",
              { source: scope },
            )
          receipt.appliedSelection = ["where"]
        }
        const recordKeys = new Set<string>()
        for (const record of output.records) {
          const key = canonicalJson([
            record.document?.scope ?? scope,
            record.id,
            record.dimensions ?? {},
          ])
          if (recordKeys.has(key))
            throw new DocsError("DOCS_SOURCE_CONFLICT", "Duplicate source record: " + key, {
              source: source.sourceId ?? scope,
            })
          recordKeys.add(key)
        }
        const factKeys = new Set<string>()
        for (const fact of output.facts ?? []) {
          const key = variantId(fact.id, fact.context)
          if (factKeys.has(key))
            throw new DocsError("DOCS_SOURCE_CONFLICT", "Duplicate source fact: " + key, {
              source: source.sourceId ?? scope,
            })
          factKeys.add(key)
        }
        const paths = new Set<string>()
        for (const asset of output.assets ?? []) {
          if (
            !isSourceAssetPath(asset.path) ||
            !(asset.bytes instanceof Uint8Array) ||
            paths.has(asset.path)
          )
            throw new DocsError(
              "DOCS_SOURCE_ASSET",
              "Expected unique relative asset paths and bytes.",
              {
                source: source.sourceId ?? scope,
              },
            )
          paths.add(asset.path)
        }
        const error = output.diagnostics?.find((item) => item.severity === "error")
        if (error)
          throw new DocsError(error.code, error.message, {
            source: error.source ?? scope,
            line: error.line,
          })
        receipt.facts = output.facts?.map((fact) => ({
          variant: variantId(fact.id, fact.context),
          revision: createHash("sha256")
            .update(factPayload(fact.type, fact.data, fact.schemaVersion, fact.priority))
            .digest("hex"),
        }))
        receipt.assets = output.assets?.map((asset) => ({
          path: asset.path,
          bytes: asset.bytes.byteLength,
          revision: createHash("sha256").update(asset.bytes).digest("hex"),
        }))
        receipt.diagnostics = output.diagnostics
        if (output.diagnostics?.length && !reported.includes(receipt)) reported.push(receipt)
        if (!track) return output
        if (!cached && cacheKey && reliable && verifiableUpstream && portableData(output, true)) {
          try {
            cached = {
              output: structuredClone(output),
              reads: observed,
              inputMetadata: metadata,
              missing,
              declarations: declared,
              globs: [...globs.values()],
              files: receipt.fileInventoryRevision,
              ...(upstreamInputs.size && { upstream: [...upstreamInputs.values()] }),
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
          const gitPins = new Map(
            [...(cached?.inputMetadata ?? metadata)].flatMap(([path, value]) => {
              const [, git] = JSON.parse(value) as [boolean, SourceReceipt["reads"][number]["git"]]
              return git ? [[path, git] as const] : []
            }),
          )
          const observedGlobs = new Map(
            [...(cached?.globs ?? globs.values())].map((glob) => [
              canonicalJson([glob.pattern, glob.exclude]),
              glob,
            ]),
          )
          if (upstreamReceipts.size) {
            receipt.upstream = [...upstreamReceipts]
              .map(([input, upstreamRevision]) => {
                for (const { path, revision, git } of input.reads) {
                  reads.set(path, revision)
                  if (git) gitPins.set(path, git)
                }
                for (const path of input.missing) absent.add(path)
                for (const glob of input.globs)
                  observedGlobs.set(canonicalJson([glob.pattern, glob.exclude]), glob)
                return {
                  source: input.adapter,
                  revision: upstreamRevision,
                }
              })
              .sort(
                (a, b) => a.source.localeCompare(b.source) || a.revision.localeCompare(b.revision),
              )
          }
          receipt.reads = [...reads.keys()].sort().map((path) => {
            const git = gitPins.get(path)
            return { path, revision: reads.get(path)!, ...(git && { git }) }
          })
          receipt.missing = [...absent].sort()
          receipt.globs = [...observedGlobs.values()].sort((a, b) =>
            canonicalJson([a.pattern, a.exclude]).localeCompare(
              canonicalJson([b.pattern, b.exclude]),
            ),
          )
          if (cached?.files) receipt.fileInventoryRevision = cached.files
          receipt.records = output.records.map((record) => ({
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
        return output
      }),
    }
    queries.set(key, result)
    return result
  }
  async function select(collection: SourceCollection<any>) {
    const scope = collection.scope ?? collection.id
    const sources = isSource(collection.from) ? [collection.from] : collection.from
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
          !collection.access &&
          !protectedCollections.has(source) &&
          placements.get(source)?.length === 1 &&
          terms &&
          typeof terms === "object" &&
          Object.values(terms).every(
            (value) => value === null || ["string", "number", "boolean"].includes(typeof value),
          )
        const loaded = load(source, sourceScope, push ? (terms as FieldSelection) : undefined)
        return (await loaded.output).records.filter(includeRecord).map((record) => {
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
    const entries = groups.flat()
    for (const record of entries) {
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
    const { where } = collection
    const records = where
      ? entries.filter((record) =>
          typeof where === "function" ? where(record.data) : matchesFields(record.data, where),
        )
      : entries
    const sort = collection.sortBy
    if (sort)
      records.sort((a, b) => {
        const left: unknown = a.data?.[sort],
          right: unknown = b.data?.[sort]
        if (
          typeof left !== typeof right ||
          (typeof left !== "string" && typeof left !== "number") ||
          (typeof right !== "string" && typeof right !== "number")
        )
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
          if (!isSourceAssetPath(asset.path) || !(asset.bytes instanceof Uint8Array))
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
            ...(asset.inheritedAccess ?? []),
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
  async function publish(sources: readonly { id: string; from: SourceInstance<any> }[]) {
    const facts: EntityInput[] = []
    const relations: RelationContribution[] = []
    const assets = new Map<string, Uint8Array>()
    const assetAccess = new Map<string, AccessRules>()
    const published: SourceReceipt[] = []
    const seen = new Set<SourceInstance<any>>()
    const ids = new Set<string>()
    for (const { id, from } of sources) {
      if (!id || ids.has(id))
        throw new DocsError("DOCS_SOURCE_CONFLICT", "Duplicate or empty Source ID.", { source: id })
      ids.add(id)
      if (seen.has(from)) continue
      seen.add(from)
      const entry = load(from, id)
      const output = await entry.output
      published.push(entry.receipt)
      facts.push(...(output.facts ?? []))
      relations.push(...(output.relations ?? []))
      const inherited = (output.facts ?? []).flatMap((fact) => fact.access ?? [])
      for (const asset of output.assets ?? []) {
        if (assets.has(asset.path))
          throw new DocsError("DOCS_SOURCE_ASSET", "Multiple sources emit " + asset.path + ".", {
            source: id,
          })
        const rules = [
          ...inherited,
          ...accessRules(asset.access, asset.path),
          ...(asset.inheritedAccess ?? []),
        ]
        assets.set(asset.path, new Uint8Array(asset.bytes))
        if (rules.length) assetAccess.set(asset.path, rules)
      }
    }
    return { facts, relations, assets, assetAccess, receipts: published }
  }
  return {
    select,
    collect,
    publish,
    receipts,
    reported,
    recordRules,
    registerCollections,
    async routeRecords(
      source: SourceInstance<unknown>,
      scope: string,
      parameters: NonNullable<SourceContext["routeParameters"]>,
    ) {
      const output = await load(source, scope, undefined, true, Object.freeze({ ...parameters }))
        .output
      return output.records.filter(includeRecord)
    },
  }
}
