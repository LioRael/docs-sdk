import type { createReader, Manifest } from "./document-reader.js"
import type { Identity } from "./model.js"
import type { Context } from "./semantic.js"

/** Resolve editions and context projections without reading document bodies. */
export function createDocumentSelector(
  reader: ReturnType<typeof createReader>,
  manifest: Pick<
    Manifest,
    "documents" | "dimensionDeclarations" | "dimensionGraph" | "dimensionPolicy"
  >,
) {
  const contextual = manifest.documents.some(
    (page) => page.availability || page.when || page.contextVariants?.length,
  )
  const hasDimensions = !!(
    manifest.dimensionDeclarations?.length ||
    manifest.dimensionGraph?.length ||
    Object.keys(manifest.dimensionPolicy?.axes ?? {}).length
  )
  return function selectDocument(
    identity: Identity,
    options: {
      match?: "exact" | "edition"
      fallback?: Context
      persisted?: Context
      locked?: Context
    } = {},
  ) {
    const exact = options.match === "exact"
    const requested = identity.dimensions ?? {}
    const { persisted, locked } = options
    const input = (values: Context) => ({ ...persisted, ...values, ...locked })
    const preferences =
      exact && (contextual || hasDimensions || persisted !== undefined || locked !== undefined)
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
    const primary = resolveFor(input(requested))
    const fallback =
      !exact && primary.status === "unsupported-context" ? options.fallback : undefined
    const selected = fallback === undefined ? requested : { ...requested, ...fallback }
    const result = fallback === undefined ? primary : resolveFor(input(selected))
    if (result.status !== "exact") return result
    const inspection =
      contextual || hasDimensions || persisted !== undefined || locked !== undefined
        ? reader.context(result.value.identity, {
            requested: selected,
            persisted,
            locked,
            edition: result.value.identity.dimensions,
          })
        : undefined
    const reading = inspection ?? result.resolution
    const effective = contextual || hasDimensions ? reading?.effective : undefined
    const page =
      inspection?.document && effective
        ? reader.project(inspection.document, effective)
        : effective
          ? null
          : result.value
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
      reading: {
        requested,
        persisted,
        effective: reading?.effective ?? result.value.identity.dimensions ?? {},
        resolved: reading?.resolved ?? result.value.identity.dimensions ?? {},
        locked,
        fallback,
      },
    }
  }
}
