import type { createReader, Manifest } from "./document-reader.js"
import type { Identity } from "./model.js"
import type { Context } from "./semantic.js"

/** Resolve editions and context projections without reading document bodies. */
export function createDocumentSelector(
  reader: ReturnType<typeof createReader>,
  manifest: Pick<Manifest, "documents">,
) {
  const contextual = manifest.documents.some(
    (page) => page.availability || page.contextVariants?.length,
  )
  return function selectDocument(
    identity: Identity,
    options: { match?: "exact" | "edition"; fallback?: Context } = {},
  ) {
    const exact = options.match === "exact"
    const requested = identity.dimensions ?? {}
    const preferences =
      exact && contextual
        ? new Set(
            reader
              .context(identity)
              .definitions.filter((axis) => axis.kind === "preference")
              .map((axis) => axis.name),
          )
        : undefined
    const resolveFor = (values: Context): ReturnType<typeof reader.resolveEdition> => {
      const dimensions = preferences
        ? Object.fromEntries(Object.entries(values).filter(([key]) => !preferences.has(key)))
        : values
      const target = { ...identity, dimensions }
      return exact ? reader.resolve(target) : reader.resolveEdition(target)
    }
    const primary = resolveFor(requested)
    const fallback =
      !exact && primary.status === "unsupported-context" ? options.fallback : undefined
    const selected = fallback === undefined ? requested : { ...requested, ...fallback }
    const result = fallback === undefined ? primary : resolveFor(selected)
    if (result.status !== "exact") return result
    const effective = contextual
      ? reader.context(result.value.identity, {
          requested: selected,
          edition: result.value.identity.dimensions,
        }).effective
      : undefined
    const page = effective ? reader.projection(result.value.identity, effective) : result.value
    if (!page)
      return {
        status: "unsupported-context" as const,
        available: [result.value.availability ?? result.value.identity.dimensions],
        resolution: result.resolution,
      }
    return {
      status:
        fallback !== undefined || result.resolution?.status === "fallback"
          ? ("fallback" as const)
          : ("exact" as const),
      value: page,
      resolution: result.resolution,
      effective,
    }
  }
}
