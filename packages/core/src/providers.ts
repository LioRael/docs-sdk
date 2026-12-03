import { createExtractionSession } from "./extraction.js"
import type { FileSource } from "./source-reference.js"
import { DocsError, type ReadSource } from "./model.js"
import { factPayload, variantId, type EntityInput, type RelationContribution } from "./semantic.js"
import { accessRules, type AccessRule, type AccessRules } from "./access.js"

export {
  type ProviderDiagnostic,
  type ProviderDeclaration,
  type ProviderOutputKind,
  type ProviderReceipt,
} from "@docs-sdk-dev/reader"
import {
  providerOutputKinds,
  type ProviderDiagnostic,
  type ProviderDeclaration,
  type ProviderReceipt,
} from "@docs-sdk-dev/reader"
export function isProviderAssetPath(path: string) {
  return (
    typeof path === "string" &&
    !/[\\:?#%\x00-\x1f]/.test(path) &&
    path.split("/").every((part) => part && part !== "." && part !== "..")
  )
}

export interface ProviderAsset {
  path: string
  bytes: Uint8Array
  access?: AccessRule
}
export interface ProviderOutput {
  /** Bind the exact emitted fact bytes to this provider's input receipt when the host supplies a digest. */
  recordFactRevisions?: boolean
  relations?: readonly RelationContribution[]
  assets?: readonly ProviderAsset[]
  entities: readonly EntityInput[]
  diagnostics?: readonly ProviderDiagnostic[]
}
export interface ContentProvider {
  id: string
  /** Identifies the provider implementation and its configuration. */
  revision: string
  /** Optional output and host requirements. Declared output kinds are checked against the collected result. */
  declaration?: ProviderDeclaration
  /** Complete required source set. Output must depend only on these bytes and the implementation/configuration revision. */
  inputs?: readonly (string | FileSource)[]
  /** Select sources from the files captured by the host before collection. */
  prepare?(snapshot: ProviderDiscovery): ContentProvider | Promise<ContentProvider>
  collect(read: ReadSource): ProviderOutput | Promise<ProviderOutput>
}
export interface ProviderDiscovery {
  files: readonly string[]
  read: ReadSource
  /** Reconstruct the captured revision preceding a report write. Omitting previousRevision removes that file. */
  snapshotRevisionWith?(path: string, previousRevision?: string): string
}

export async function prepareProviders(
  providers: readonly ContentProvider[],
  snapshot: ProviderDiscovery,
  session = createExtractionSession(snapshot.read),
) {
  return Promise.all(
    providers.map(async (provider) => {
      if (!provider.prepare) return provider
      const selected = new Set<string>()
      const read: ReadSource = async (path) => {
        const input = await snapshot.read(path)
        selected.add(path)
        return input
      }
      const prepared = await session.run(
        provider,
        "prepare",
        async () => undefined,
        () => provider.prepare!({ ...snapshot, read: session.reader(read) }),
      )
      if (prepared.id !== provider.id || prepared.prepare)
        throw new DocsError(
          "DOCS_PROVIDER_INVALID",
          "Preparation must return a ready provider with the original ID.",
          { source: provider.id },
        )
      if (!selected.size) return prepared
      const inputs =
        prepared.inputs &&
        [
          ...new Set([
            ...prepared.inputs.map((item) => (typeof item === "string" ? item : item.path)),
            ...selected,
          ]),
        ].sort()
      return {
        ...prepared,
        inputs,
        async collect(read: ReadSource) {
          await Promise.all([...selected].map(read))
          return prepared.collect(read)
        },
      }
    }),
  )
}

/** Host-owned, in-memory cache. Holds at most one output per provider ID. */
export type ProviderCache = Map<string, ProviderCacheEntry>
export interface ProviderCacheEntry {
  key: string
  output: ProviderOutput
}
/** A host may persist declared provider outputs. Core checks the key again before using a hit. */
export interface ProviderCacheStore {
  get(
    provider: string,
    key: string,
  ): ProviderCacheEntry | undefined | Promise<ProviderCacheEntry | undefined>
  /** A Map returns itself, a database may return a completion promise. Both are accepted. */
  set(provider: string, entry: ProviderCacheEntry): unknown
}
function distinctNames(values: unknown): values is readonly string[] {
  return (
    Array.isArray(values) &&
    values.every(
      (value) => typeof value === "string" && value.trim() === value && value.length > 0,
    ) &&
    new Set(values).size === values.length
  )
}

function providerDeclaration(provider: ContentProvider) {
  const declaration = provider.declaration
  if (declaration === undefined) return
  if (
    !declaration ||
    !distinctNames(declaration.outputs) ||
    declaration.outputs.some((kind) => !providerOutputKinds.includes(kind)) ||
    (declaration.entityTypes !== undefined &&
      (!declaration.outputs.includes("entities") || !distinctNames(declaration.entityTypes))) ||
    (declaration.runtime !== undefined &&
      (typeof declaration.runtime !== "string" || !declaration.runtime.trim())) ||
    (declaration.credentialNames !== undefined && !distinctNames(declaration.credentialNames))
  )
    throw new DocsError(
      "DOCS_PROVIDER_DECLARATION",
      "Invalid provider output or host requirements.",
      { source: provider.id },
    )
  const { outputs, entityTypes, runtime, credentialNames } = declaration
  return {
    outputs: [...outputs],
    ...(entityTypes !== undefined && { entityTypes: [...entityTypes] }),
    ...(runtime !== undefined && { runtime }),
    ...(credentialNames !== undefined && { credentialNames: [...credentialNames] }),
  }
}

function verifyProviderOutput(
  id: string,
  declaration: ProviderDeclaration,
  output: ProviderOutput,
) {
  const emitted = providerOutputKinds.find(
    (kind) =>
      !declaration.outputs.includes(kind) &&
      (output[kind]?.length ||
        (kind === "relations" && output.entities.some((entity) => entity.relations?.length))),
  )
  if (emitted)
    throw new DocsError("DOCS_PROVIDER_DECLARATION", `Provider emitted undeclared ${emitted}.`, {
      source: id,
    })
  const entityTypes = declaration.entityTypes
  const unexpected =
    entityTypes && output.entities.find((entity) => !entityTypes.includes(entity.type))
  if (unexpected)
    throw new DocsError(
      "DOCS_PROVIDER_DECLARATION",
      `Provider emitted undeclared entity type ${unexpected.type}.`,
      { source: id },
    )
}

/** Run page-independent providers against one host source reader. Each source is captured once in this run. */
export async function runProviders(
  providers: readonly ContentProvider[],
  read: ReadSource,
  digestAsset?: (bytes: Uint8Array) => string,
  reuse?: { cache: ProviderCacheStore; hostRevision?: string },
  session = createExtractionSession(read),
) {
  const ids = new Set<string>()
  const entities: EntityInput[] = []
  const relations: RelationContribution[] = []
  const receipts: ProviderReceipt[] = []
  const assets = new Map<string, Uint8Array>()
  const assetAccess = new Map<string, AccessRules>()
  for (const provider of providers) {
    if (provider.prepare)
      throw new DocsError(
        "DOCS_PROVIDER_INVALID",
        "Prepare this provider with a captured file list before collecting it.",
        { source: provider.id },
      )
    if (!provider.id || !provider.revision || ids.has(provider.id))
      throw new DocsError("DOCS_PROVIDER_INVALID", "Providers need a distinct ID and a revision.", {
        source: provider.id,
      })
    ids.add(provider.id)
    const declaration = providerDeclaration(provider)
    const inputs = new Map<string, ProviderReceipt["inputs"][number]>()
    const orderedInputs = () => [...inputs.keys()].sort().map((path) => inputs.get(path)!)
    const declared =
      provider.inputs &&
      new Set(provider.inputs.map((input) => (typeof input === "string" ? input : input.path)))
    if (
      declared &&
      (declared.size !== provider.inputs!.length || [...declared].some((path) => !path))
    )
      throw new DocsError("DOCS_PROVIDER_INPUT", "Expected distinct nonempty input paths.", {
        source: provider.id,
      })
    const readInput: ReadSource = async (source) => {
      if (declared && !declared.has(source))
        throw new DocsError("DOCS_PROVIDER_INPUT", `Undeclared input for ${provider.id}.`, {
          source,
        })
      const file = await session.read(source)
      inputs.set(source, {
        source,
        revision: file.revision,
        ...(file.git && { git: { ...file.git } }),
      })
      return {
        get text() {
          return file.text
        },
        revision: file.revision,
        ...(file.git && { git: { ...file.git } }),
        ...(file.bytes && { bytes: () => new Uint8Array(file.bytes!()) }),
      }
    }
    session.reader(readInput)
    if (declared) await Promise.all([...declared].map(readInput))
    const ordered = orderedInputs()
    const key =
      declared && reuse
        ? JSON.stringify([
            reuse.hostRevision,
            provider.revision,
            ordered,
            ...(session.accessRevision ? [session.accessRevision] : []),
            ...(declaration ? [declaration] : []),
          ])
        : undefined
    let reused = false
    const result = await session.run(
      provider,
      "provider",
      async () => {
        const existing = key ? await reuse!.cache.get(provider.id, key) : undefined
        reused = !!existing && existing.key === key
        return reused ? structuredClone(existing!.output) : undefined
      },
      () => provider.collect(readInput),
    )
    session.check()
    if (declaration) verifyProviderOutput(provider.id, declaration, result)
    for (const relation of result.relations ?? []) relations.push(relation)
    for (const entity of result.entities) entities.push(entity)
    const inheritedAccess = result.entities.flatMap((entity) => entity.access ?? [])
    const emitted = (result.assets ?? [])
      .map((asset) => {
        if (!isProviderAssetPath(asset.path) || !(asset.bytes instanceof Uint8Array))
          throw new DocsError("DOCS_PROVIDER_ASSET", "Expected a relative asset path and bytes.", {
            source: provider.id,
          })
        if (assets.has(asset.path))
          throw new DocsError("DOCS_PROVIDER_ASSET", `Duplicate provider asset ${asset.path}.`, {
            source: provider.id,
          })
        const bytes = new Uint8Array(asset.bytes)
        assets.set(asset.path, bytes)
        const rules = [...inheritedAccess, ...accessRules(asset.access, asset.path)]
        if (rules.length) assetAccess.set(asset.path, rules)
        return {
          path: asset.path,
          bytes: bytes.byteLength,
          ...(digestAsset && { revision: digestAsset(bytes) }),
        }
      })
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    if (key && !reused)
      await reuse!.cache.set(provider.id, { key, output: structuredClone(result) })
    const facts =
      result.recordFactRevisions && digestAsset
        ? result.entities.map((entity) => ({
            variant: variantId(entity.id, entity.context),
            revision: digestAsset(
              new TextEncoder().encode(
                factPayload(entity.type, entity.data, entity.schemaVersion, entity.priority),
              ),
            ),
          }))
        : undefined
    const receipt: ProviderReceipt = {
      ...(facts && { facts }),
      ...(emitted.length ? { assets: emitted } : {}),
      id: provider.id,
      revision: provider.revision,
      inputs: declared ? ordered : orderedInputs(),
      diagnostics: result.diagnostics ?? [],
      ...(declaration && {
        declaration: { ...declaration, refresh: declared ? "captured-inputs" : "per-run" },
      }),
    }
    receipts.push(receipt)
    session.providers.set(provider.id, { facts: result.entities, receipt, captured: !!declared })
  }
  return { entities, relations, receipts, assets, assetAccess }
}
