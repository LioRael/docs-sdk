import {
  DocsError,
  type RegisteredDimension,
  type DimensionDeclaration,
  type DimensionDefinitions,
} from "@docs-sdk-dev/reader"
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
    url: false,
  }))
  const tabs = host?.grants.Tabs
  return {
    keys: [...(host?.keys ?? []), ...keys],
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
