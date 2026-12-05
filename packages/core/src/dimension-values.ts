import {
  defineDimensions as defineResolvedDimensions,
  type Dimension,
  type DimensionValueId,
  type DimensionDefinitions,
  type PublishedNavigation,
} from "@docs-sdk-dev/reader"
import { navigationChoiceIds } from "./navigation-builder.js"

interface NavigationDimensionValues {
  readonly from: "navigation"
  readonly id: string
  readonly role: string
}

/** A declarative reference to a build-time semantic resource. */
export type DerivedDimensionValues = NavigationDimensionValues

/** The resource projections available within one publication or authorized view. */
export interface DimensionValueResources {
  navigationViews?: readonly PublishedNavigation[]
}

/** Stable resource choices represented in a published view. */
export function publishedDimensionValueIds(
  reference: DerivedDimensionValues,
  resources: DimensionValueResources,
): ReadonlySet<string> {
  switch (reference.from) {
    case "navigation":
      return navigationChoiceIds(resources.navigationViews, {
        view: reference.id,
        role: reference.role,
      })
  }
  return new Set()
}

export type AuthorDimensionDefinitions = Readonly<
  Record<
    string,
    Omit<Dimension, "values"> & { values?: Dimension["values"] | DerivedDimensionValues }
  >
>

/** Author-side selection uses literal values where declared and strings for derived choices. */
export type DimensionSelection<D extends AuthorDimensionDefinitions> = {
  [Name in keyof D]?: D[Name] extends { values: readonly (infer Value)[] }
    ? DimensionValueId<Value>
    : string
}

/** Use the stable placement IDs of unconditional groups with the given role in a Navigation View. */
export function fromNavigation(
  id: string,
  { role }: { role: string },
): Extract<DerivedDimensionValues, { from: "navigation" }> {
  return { from: "navigation", id, role }
}

/** Keep one reusable dimension declaration with literal values for bindings and configuration. */
export function defineDimension<const D extends AuthorDimensionDefinitions[string]>(
  definition: D,
): D {
  return definition
}

/** Declare project dimensions. Resource references are resolved and validated during project loading. */
export function defineDimensions<const D extends AuthorDimensionDefinitions>(
  definitions: D & {
    [Name in keyof D]: {
      default?: NoInfer<DimensionSelection<D>[Name]>
      defaults?: readonly {
        value: NonNullable<NoInfer<DimensionSelection<D>[Name]>>
        when: NonNullable<Dimension["when"]>
      }[]
    }
  },
): D {
  if (!Object.values(definitions ?? {}).some((axis) => axis?.values && !Array.isArray(axis.values)))
    defineResolvedDimensions(definitions as DimensionDefinitions)
  return definitions
}
