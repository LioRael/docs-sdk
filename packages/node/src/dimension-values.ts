import {
  DocsError,
  navigationChoiceIds,
  type AuthorDimensionDefinitions,
  type NavigationDefinition,
  type NavigationViewDefinition,
} from "@docs-sdk-dev/core"
import { defineDimensions, type DimensionDefinitions } from "@docs-sdk-dev/reader"

export function resolveDimensionValues(
  dimensions: AuthorDimensionDefinitions,
  views: Readonly<Record<string, NavigationViewDefinition>> | undefined,
  source: string,
) {
  const navigation: Record<string, { view: string; role: string }> = Object.create(null)
  const definitions = defineDimensions(
    Object.fromEntries(
      Object.entries(dimensions).map(([name, axis]) => {
        const { values } = axis ?? {}
        if (!values || Array.isArray(values) || typeof values !== "object") return [name, axis]
        const fail = (message: string): never => {
          throw new DocsError("DOCS_DIMENSION_VALUES_INVALID", message, {
            source,
            field: "dimensions." + name + ".values",
          })
        }
        if (
          !("from" in values) ||
          values.from !== "navigation" ||
          typeof values.id !== "string" ||
          !values.id ||
          typeof values.role !== "string" ||
          !values.role.trim()
        )
          return fail("Expected a dimension values resource reference.")
        if (axis.kind !== "preference")
          return fail("Navigation placement IDs are available as reading preferences.")
        const { id, role } = values
        const view = views && Object.hasOwn(views, id) ? views[id] : undefined
        if (!view) return fail("Unknown navigation view " + id + ".")
        if ("records" in view)
          return fail("Use declared navigation groups for dimension values in " + id + ".")
        const result = new Set<string>()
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
            const when = conditional || !!Object.keys(node.context ?? {}).length
            if (visiting.has(node)) return fail("Cycle in navigation view " + id + ".")
            if (node.role === role) {
              if (when)
                return fail(
                  "Dimension values require unconditional navigation placements in " + id + ".",
                )
              if (!placement)
                return fail(
                  "Set stable IDs for matching navigation groups and their ancestors in " +
                    id +
                    ".",
                )
              if (result.has(placement)) return fail("Duplicate dimension value " + placement + ".")
              result.add(placement)
            }
            visiting.add(node)
            visit(node.children, placement, when)
            visiting.delete(node)
          }
        }
        visit(view, encodeURIComponent(id), false)
        if (!result.size)
          return fail("No navigation placements with role " + role + " in " + id + ".")
        if (axis.default !== undefined && !result.has(axis.default))
          return fail("Default dimension value " + axis.default + " is absent from " + id + ".")
        navigation[name] = { view: id, role }
        return [name, { ...axis, values: [...result] }]
      }),
    ) as DimensionDefinitions,
  )
  return { definitions, navigation }
}

/** A transform can change the rendered tree after static dimension declarations are resolved. */
export function validateDerivedDimensionPlacements(
  definition: Pick<
    import("./load-config.js").ProjectDefinition,
    "derivedDimensionViews" | "preferences"
  >,
  views: readonly import("@docs-sdk-dev/reader").PublishedNavigation[] | undefined,
  source?: string,
) {
  const { derivedDimensionViews, preferences } = definition
  if (!derivedDimensionViews) return
  for (const [name, selector] of Object.entries(derivedDimensionViews)) {
    const ids = navigationChoiceIds(views, selector)
    const missing = preferences?.[name]?.values.filter((value) => !ids.has(value))
    if (missing?.length)
      throw new DocsError(
        "DOCS_DIMENSION_VALUES_INVALID",
        "Navigation placements must appear in a published edition: " + missing.join(", ") + ".",
        { source, field: "dimensions." + name + ".values" },
      )
  }
}
