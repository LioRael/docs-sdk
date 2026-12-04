import {
  defineDimensions as defineResolvedDimensions,
  type Dimension,
  type DimensionDefinitions,
} from "@docs-sdk-dev/reader"

/** A declarative reference to a build-time semantic resource. */
export interface DerivedDimensionValues {
  readonly from: "navigation"
  readonly id: string
  readonly role: string
}

export type AuthorDimensionDefinitions = Readonly<
  Record<
    string,
    Omit<Dimension, "values"> & { values?: Dimension["values"] | DerivedDimensionValues }
  >
>

/** Author-side selection uses literal values where declared and strings for derived choices. */
export type DimensionSelection<D extends AuthorDimensionDefinitions> = {
  [Name in keyof D]?: D[Name] extends { values: readonly (infer Value extends string)[] }
    ? Value
    : string
}

/** Use the stable placement IDs of unconditional groups with the given role in a Navigation View. */
export function fromNavigation(id: string, { role }: { role: string }): DerivedDimensionValues {
  return { from: "navigation", id, role }
}

/** Declare project dimensions. Resource references are resolved and validated during project loading. */
export function defineDimensions<const D extends AuthorDimensionDefinitions>(definitions: D): D {
  if (!Object.values(definitions ?? {}).some((axis) => axis?.values && !Array.isArray(axis.values)))
    defineResolvedDimensions(definitions as DimensionDefinitions)
  return definitions
}
