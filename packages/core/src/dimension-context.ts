import {
  DocsError,
  type RegisteredDimension,
  type ContextPolicy,
  type Identity,
  type DimensionDeclaration,
  type DimensionDefinitions,
} from "@docs-sdk-dev/reader"
import type { ContentScope } from "./model.js"
import type { PublishedContext } from "./context.js"

/** A page exposes only the finite keys visible at its semantic identity. Existing host grants retain their authority. */
export function dimensionContext(
  dimensions: readonly RegisteredDimension[],
  host?: PublishedContext,
  selection?: {
    policy: ContextPolicy
    identity: Identity
    placement?: Readonly<Record<string, string>>
  },
): PublishedContext | undefined {
  const existing = new Set(host?.keys.map((key) => key.id))
  const bound = new Map<string, RegisteredDimension>()
  for (const axis of dimensions) {
    const key = axis.contextKey ?? axis.name
    if (
      !axis.values.length ||
      (existing.has(key) && !axis.contextKey && host?.dimensionBindings?.[key] !== axis.id)
    )
      continue
    if (bound.has(key))
      throw new DocsError(
        "DOCS_DIMENSION_CONFLICT",
        `Multiple dimensions bind Context key ${key}.`,
        { field: key },
      )
    bound.set(key, axis)
  }
  const bindings = Object.fromEntries([...bound].map(([key, axis]) => [key, axis.id]))
  const implicit = [...bound].filter(([key]) => !existing.has(key)).map(([, axis]) => axis)
  if (!implicit.length && !host) return
  const keys = implicit.map((axis) => ({
    id: axis.contextKey ?? axis.name,
    values: axis.values,
    default: axis.default ?? axis.values[0]!,
    url: axis.kind === "preference" ? axis.url !== false : false,
  }))
  const tabs = host?.grants.Tabs
  const implicitKeys = keys.map(({ id }) => id)
  const conditional = dimensions.some((axis) => axis.when || axis.defaults || axis.valueConditions)
  const hasSelectionRules =
    conditional || !!(selection?.policy.profiles || selection?.policy.compatibility)
  const policy = hasSelectionRules &&
    selection && {
      profiles: selection.policy.profiles,
      compatibility: selection.policy.compatibility,
      dimensions: Object.fromEntries(
        dimensions.map(
          ({ name, kind, values, default: fallback, when, defaults, valueConditions }) => [
            name,
            {
              kind: kind === "preference" ? kind : undefined,
              values: valueConditions
                ? values.map((value) =>
                    Object.hasOwn(valueConditions, value)
                      ? { id: value, when: valueConditions[value] }
                      : value,
                  )
                : values,
              default: fallback,
              when,
              defaults,
            },
          ],
        ),
      ),
    }
  const names = [...bound].filter(([key, axis]) => key !== axis.name)
  return {
    ...host,
    keys: [
      ...(host?.keys ?? []).map((key) => {
        const axis = bound.get(key.id)
        return axis
          ? {
              ...key,
              values: axis.values,
              default: axis.default ?? axis.values[0]!,
              url: axis.url !== false,
            }
          : key
      }),
      ...keys,
    ],
    dimensionBindings: bindings,
    ...((hasSelectionRules || names.length) && {
      dimensionSelection: {
        ...(policy && { policy }),
        names: Object.fromEntries(names.map(([key, axis]) => [key, axis.name])),
        edition: hasSelectionRules
          ? { ...selection?.placement, ...selection?.identity.dimensions }
          : {},
      },
    }),
    grants: {
      ...host?.grants,
      Tabs: {
        ...tabs,
        read: [...new Set([...(tabs?.read ?? []), ...implicitKeys])],
        write: [...new Set([...(tabs?.write ?? []), ...implicitKeys])],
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
    ...(contract.dimensionBindings && {
      dimensionBindings: Object.fromEntries(
        Object.entries(contract.dimensionBindings).filter(
          ([id]) => !Object.hasOwn(scope.values, id),
        ),
      ),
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
