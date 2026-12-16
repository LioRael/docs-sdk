import { projectReadingChoices } from "@docs-sdk-dev/reader"
import {
  DocsError,
  publishedDimensionValueIds,
  type AuthorDimensionDefinitions,
  type DerivedDimensionValues,
  type DimensionValueResources,
  type NavigationDefinition,
  type NavigationViewDefinition,
} from "@docs-sdk-dev/core"
import {
  dimensionValueIds,
  defineDimensions,
  type Dimension,
  type DimensionDefinitions,
} from "@docs-sdk-dev/reader"

interface AuthoredResources {
  navigationViews?: Readonly<Record<string, NavigationViewDefinition>>
}

type Fail = (message: string) => never

function dimensionValueError(name: string, source?: string): Fail {
  return (message) => {
    throw new DocsError("DOCS_DIMENSION_VALUES_INVALID", message, {
      source,
      field: "dimensions." + name + ".values",
    })
  }
}

function readReference(value: object, fail: Fail): DerivedDimensionValues {
  if (!("from" in value) || !("id" in value) || typeof value.id !== "string" || !value.id)
    return fail("Expected a dimension values resource reference.")
  switch (value.from) {
    case "navigation":
      if ("role" in value && typeof value.role === "string" && value.role.trim())
        return { from: "navigation", id: value.id, role: value.role }
  }
  return fail("Expected a dimension values resource reference.")
}

function navigationValues(
  { id, role }: Extract<DerivedDimensionValues, { from: "navigation" }>,
  views: AuthoredResources["navigationViews"],
  fail: Fail,
): string[] {
  const view = views && Object.hasOwn(views, id) ? views[id] : undefined
  if (!view) return fail("Unknown navigation view " + id + ".")
  if ("records" in view)
    return fail("Use declared navigation groups for dimension values in " + id + ".")
  const values: string[] = []
  const visiting = new Set<NavigationDefinition>()
  function visit(
    nodes: readonly (NavigationDefinition | { kind: "auto" })[] | undefined,
    parent: string | undefined,
    conditional: boolean,
  ) {
    for (const node of nodes ?? []) {
      if (node?.kind !== "group" && node?.kind !== "directory") continue
      const key =
        node.id ??
        (node.kind === "directory" && typeof node.path === "string"
          ? node.path.split("/").at(-1)
          : undefined)
      const placement = parent && key ? parent + "/" + encodeURIComponent(key) : undefined
      const when =
        conditional || node.when !== undefined || !!Object.keys(node.context ?? {}).length
      if (visiting.has(node)) return fail("Cycle in navigation view " + id + ".")
      if (node.role === role) {
        if (when)
          return fail("Dimension values require unconditional navigation placements in " + id + ".")
        if (!placement)
          return fail(
            "Set stable IDs for matching navigation groups and their ancestors in " + id + ".",
          )
        values.push(placement)
      }
      visiting.add(node)
      visit(node.children, placement, when)
      visiting.delete(node)
    }
  }
  visit(view, encodeURIComponent(id), false)
  if (!values.length) return fail("No navigation placements with role " + role + " in " + id + ".")
  return values
}

function authoredValues(
  reference: DerivedDimensionValues,
  resources: AuthoredResources,
  dimension: Omit<Dimension, "values">,
  fail: Fail,
): string[] {
  switch (reference.from) {
    case "navigation":
      if (dimension.kind !== "preference")
        return fail("Navigation placement IDs are available as reading preferences.")
      return navigationValues(reference, resources.navigationViews, fail)
  }
}

export function resolveDimensionValues(
  dimensions: AuthorDimensionDefinitions,
  resources: AuthoredResources,
  source: string,
): {
  definitions: DimensionDefinitions
  sources: Readonly<Record<string, DerivedDimensionValues>>
} {
  const sources = Object.create(null) as Record<string, DerivedDimensionValues>
  const definitions = defineDimensions(
    Object.fromEntries(
      Object.entries(dimensions).map(([name, axis]) => {
        const { values } = axis ?? {}
        if (!values || Array.isArray(values) || typeof values !== "object") return [name, axis]
        const fail = dimensionValueError(name, source)
        const reference = readReference(values, fail)
        const resolved = authoredValues(reference, resources, axis, fail)
        const distinct = new Set<string>()
        for (const value of resolved) {
          if (distinct.has(value)) return fail("Duplicate dimension value " + value + ".")
          distinct.add(value)
        }
        if (axis.default !== undefined && !distinct.has(axis.default))
          return fail(
            "Default dimension value " + axis.default + " is absent from " + reference.id + ".",
          )
        sources[name] = reference
        return [name, { ...axis, values: resolved }]
      }),
    ) as DimensionDefinitions,
  )
  return { definitions, sources }
}

/** A resource must retain a usable published representation of every choice it contributes. */
export function validatePublishedDimensionValues(
  definition: Pick<
    import("./load-config.js").ProjectDefinition,
    "derivedDimensionSources" | "editions" | "dimensionDeclarations"
  >,
  resources: DimensionValueResources,
  source?: string,
) {
  const { derivedDimensionSources, editions, dimensionDeclarations } = definition
  const preferences = projectReadingChoices(dimensionDeclarations)
  for (const [name, reference] of Object.entries(derivedDimensionSources ?? {})) {
    const ids = publishedDimensionValueIds(reference, resources)
    const values = preferences?.[name]?.values ?? editions?.axes?.[name]?.values
    const missing = values && dimensionValueIds(values).filter((value) => !ids.has(value))
    if (missing?.length)
      dimensionValueError(
        name,
        source,
      )("Derived choices must appear in a published edition: " + missing.join(", ") + ".")
  }
}
