import {
  DocsError,
  type RegisteredDimension,
  type DimensionDeclaration,
  type DimensionDefinitions,
} from "@docs-sdk-dev/reader"
import type { ContentScope } from "./model.js"
import type { PublishedContext } from "./context.js"

/** A page exposes only the finite keys visible at its semantic identity. Existing host grants retain their authority. */
export function dimensionContext(
  dimensions: readonly RegisteredDimension[],
  host?: PublishedContext,
): PublishedContext | undefined {
  const existing = new Set(host?.keys.map((key) => key.id))
  const implicit = dimensions.filter((axis) => !existing.has(axis.name) && axis.values.length)
  if (!implicit.length) return host
  const keys = implicit.map((axis) => ({
    id: axis.name,
    values: axis.values,
    default: axis.default ?? axis.values[0]!,
    url: axis.kind === "preference" ? axis.url !== false : false,
  }))
  const tabs = host?.grants.Tabs
  return {
    ...host,
    keys: [...(host?.keys ?? []), ...keys],
    dimensionKeys: [...(host?.dimensionKeys ?? []), ...keys.map((key) => key.id)],
    grants: {
      ...host?.grants,
      Tabs: {
        ...tabs,
        read: [...(tabs?.read ?? []), ...keys.map((key) => key.id)],
        write: [...(tabs?.write ?? []), ...keys.map((key) => key.id)],
      },
    },
  }
}

/** Apply a placement's preferences without granting any component a new read or write capability. */
export function scopedContext(
  contract: PublishedContext | undefined,
  scope?: ContentScope,
  source?: string,
): PublishedContext | undefined {
  if (!scope || !Object.keys(scope.values).length) return contract
  const definitions = new Map(contract?.keys.map((key) => [key.id, key]))
  const inheritedLocks = new Set(contract?.locked)
  const locked = new Set([...inheritedLocks, ...(scope.locked ?? [])])
  for (const [id, value] of Object.entries(scope.values)) {
    const key = definitions.get(id)
    if (inheritedLocks.has(id) && key?.default !== value)
      throw new DocsError("DOCS_CONTEXT_INVALID", "Cannot override the host lock for " + id + ".", {
        source,
        field: "context." + id,
      })
    if (!key || (key.values ? !key.values.includes(value) : typeof key.default !== "string"))
      throw new DocsError(
        "DOCS_CONTEXT_INVALID",
        "Unknown context value " + id + " = " + value + ".",
        {
          source,
          field: "context." + id,
        },
      )
  }
  if (!contract) return contract
  return {
    ...contract,
    ...(contract.dimensionKeys && {
      dimensionKeys: contract.dimensionKeys.filter((id) => !Object.hasOwn(scope.values, id)),
    }),
    ...(locked.size && { locked: [...locked] }),
    keys: contract.keys.map((key) =>
      Object.hasOwn(scope.values, key.id)
        ? {
            ...key,
            default: scope.values[key.id]!,
            url: false,
            persistence: undefined,
            ...(locked.has(key.id) && { writable: false }),
          }
        : key,
    ),
    grants: Object.fromEntries(
      Object.entries(contract.grants).map(([id, grant]) => {
        const locks = grant.read.filter(
          (key) => locked.has(key) && !grant.scope?.locked?.includes(key),
        )
        const write = grant.write?.filter((key) => !locked.has(key))
        if (!locks.length) return [id, { ...grant, write }]
        const values = { ...grant.scope?.values }
        for (const key of locks) values[key] = scope.values[key] ?? definitions.get(key)!.default
        return [
          id,
          {
            ...grant,
            write,
            scope: { values, locked: [...new Set([...(grant.scope?.locked ?? []), ...locks])] },
          },
        ]
      }),
    ),
  }
}

/** Retain author provenance when declarations from an entry, overlay or source record contribute to one document. */
export function documentDimensions(
  scope: string,
  entry: {
    id: string
    dimensionDefinitions?: DimensionDefinitions
    dimensionDeclarations?: readonly DimensionDeclaration[]
  },
  source: string,
): DimensionDeclaration[] {
  for (const declaration of entry.dimensionDeclarations ?? []) {
    const owner = declaration.owner
    if (owner.kind !== "document" || owner.scope !== scope || owner.id !== entry.id)
      throw new DocsError(
        "DOCS_DIMENSION_CONFLICT",
        "A document may contribute definitions only to its own logical identity.",
        { source },
      )
  }
  return [
    ...(entry.dimensionDeclarations ?? []),
    ...(entry.dimensionDefinitions
      ? [
          {
            owner: { kind: "document" as const, scope, id: entry.id },
            definitions: entry.dimensionDefinitions,
            source,
          },
        ]
      : []),
  ]
}
