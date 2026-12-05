import {
  documentDimensions,
  canonicalJson,
  DocsError,
  validateConfig,
  type createCompiler,
  type Document,
  type Entry,
  type PageInput,
  type TemplateConfig,
} from "@docs-sdk-dev/core"
import { documentKey } from "@docs-sdk-dev/reader"
import { doc } from "@docs-sdk-dev/reader"
import { resolveDimensionData } from "@docs-sdk-dev/core/resources"
import { accessRules } from "@docs-sdk-dev/core/access"

interface Overlay {
  file: string
  access?: PageInput["access"]
  editionAccess?: PageInput["editionAccess"]
  sectionAccess?: PageInput["sectionAccess"]
  outline?: PageInput["outline"]
  outlineOrigins?: PageInput["defaultOrigins"]
  metadata?: PageInput["metadata"]
  showMetadata?: PageInput["showMetadata"]
  dimensionDeclarations: ReturnType<typeof documentDimensions>
  patch: TemplateConfig
  data?: Record<string, unknown>
  pin?: string
}

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value)

/** Separate explicitly scoped overlays from full authored pages before assembling either one. */
export function entryOverlays(input: PageInput[]) {
  const overlays = new Map<string, Overlay>()
  const pages = input.filter((page) => {
    const fields = page.meta
    if (fields?.overlay !== true) return true
    const invalid = (message: string): never => {
      throw new DocsError("DOCS_OVERLAY_INVALID", message, { source: page.file })
    }
    for (const field of Object.keys(fields))
      if (
        !["for", "overlay", "upstreamRevision", "data", "sectionOrder", "sections"].includes(field)
      )
        invalid("Unknown overlay field " + field + ".")
    if (fields.for !== undefined && typeof fields.for !== "string")
      invalid("for must be a document identity.")
    const target = typeof fields.for === "string" ? doc(fields.for) : page
    const key = documentKey({ scope: target.scope, id: target.id, dimensions: page.dimensions })
    if (overlays.has(key)) invalid("Two overlays target " + key + ".")
    if (fields.data !== undefined && !record(fields.data))
      invalid("Overlay data must be an object of fields.")
    if (
      fields.upstreamRevision !== undefined &&
      (typeof fields.upstreamRevision !== "string" ||
        !/^[0-9a-f]{64}$/.test(fields.upstreamRevision))
    )
      invalid("upstreamRevision must be the generated document digest.")
    if (page.text?.trim()) invalid("Use an explicit section override to place overlay prose.")
    overlays.set(key, {
      file: page.file,
      access: page.access,
      editionAccess: page.editionAccess,
      sectionAccess: page.sectionAccess,
      outline: page.outline,
      outlineOrigins: page.defaultOrigins?.filter(({ field }) => field === "outline"),
      metadata: page.metadata,
      showMetadata: page.showMetadata,
      dimensionDeclarations: documentDimensions(
        target.scope,
        { ...page, id: target.id },
        page.file,
      ),
      data: fields.data as Overlay["data"],
      pin: fields.upstreamRevision as Overlay["pin"],
      patch: {
        sections: fields.sections as TemplateConfig["sections"],
        order: fields.sectionOrder as TemplateConfig["order"],
      },
    })
    return false
  })
  for (const page of pages)
    if (overlays.has(documentKey(page)))
      throw new DocsError(
        "DOCS_OVERLAY_INVALID",
        "A full authored replacement and an overlay target the same edition.",
        { source: page.file },
      )
  return { pages, overlays }
}

type Compiler = ReturnType<typeof createCompiler>
export function generatedCompiler(
  compiler: Compiler,
  overlays: ReadonlyMap<string, Overlay>,
  digest: (text: string) => string,
): Compiler {
  return {
    ...compiler,
    async collection(collection, entries, settings) {
      const upstream = await compiler.collection(collection, entries, settings)
      return Promise.all(
        upstream.map(async (page, index) => {
          const source = page.provenance[0]!.source
          const revision = digest(canonicalJson(page))
          const origin = { collection: collection.id, source, upstreamRevision: revision }
          const overlay = overlays.get(page.key)
          if (!overlay) return { ...page, origin: { ...origin, kind: "generated" as const } }
          if (overlay.pin && revision !== overlay.pin)
            throw new DocsError(
              "DOCS_OVERLAY_STALE",
              "Review the changed generated document before updating the overlay pin to " +
                revision +
                ".",
              { source: overlay.file },
            )
          const entry = entries[index]!
          if (entry.replace !== undefined || (overlay.data && !record(entry.data)))
            throw new DocsError(
              "DOCS_OVERLAY_INVALID",
              "Data and section overlays require a generated template entry with compatible data.",
              { source: overlay.file },
            )
          const patch = validateConfig(
            collection.template.sections.map((s) => s.id),
            overlay.patch,
            overlay.file,
          )
          const sections = { ...entry.sections }
          for (const [id, override] of Object.entries(patch.sections ?? {}))
            sections[id] = { ...sections[id], ...override }
          const accessOrigins = [...(entry.accessOrigins ?? [])]
          for (const kind of ["document", "edition"] as const) {
            const rules = accessRules(
              kind === "document" ? overlay.access : overlay.editionAccess,
              overlay.file,
            )
            if (rules.length)
              accessOrigins.push({
                resource: { kind, identity: page.identity, route: page.route },
                rules,
              })
          }
          const data =
            overlay.data && Object.hasOwn(overlay.data, "$overlay")
              ? (resolveDimensionData(
                  [
                    {
                      context: page.identity.dimensions,
                      data: overlay.data,
                      source: overlay.file,
                      revision,
                    },
                  ],
                  page.identity.dimensions,
                  entry.data as Record<string, unknown>,
                )?.data ?? entry.data)
              : overlay.data
                ? { ...entry.data, ...overlay.data }
                : entry.data
          const updated = {
            ...entry,
            data,
            sections,
            ...(accessOrigins.length && { accessOrigins }),
            ...(overlay.sectionAccess && {
              sectionAccess: { ...entry.sectionAccess, ...overlay.sectionAccess },
            }),
            order: patch.order ?? entry.order,
          } as Entry<typeof entry.data>
          const [result] = await compiler.collection(collection, [updated], {
            ...settings,
            authoredSections: { source: overlay.file, sections: patch.sections },
          })
          const provenance = { source: overlay.file, layer: "entry" as const }
          return {
            ...result!,
            ...(overlay.outline !== undefined && {
              outline: overlay.outline,
              defaultOrigins: [
                ...(result!.defaultOrigins ?? []),
                ...(overlay.outlineOrigins ?? []),
              ],
            }),
            ...(overlay.metadata && { metadata: overlay.metadata, metadataSource: overlay.file }),
            ...(overlay.showMetadata !== undefined && { showMetadata: overlay.showMetadata }),
            ...(overlay.dimensionDeclarations.length && {
              dimensionDeclarations: [
                ...(result!.dimensionDeclarations ?? []),
                ...overlay.dimensionDeclarations,
              ],
            }),
            origin: { ...origin, kind: "overlay" as const, authored: overlay.file },
            provenance: [...result!.provenance, provenance],
            sections: result!.sections.map((section) => {
              const previous = page.sections.find((item) => item.id === section.id)
              const patched = !!(
                overlay.data ||
                patch.sections?.[section.id] ||
                overlay.sectionAccess?.[section.id]
              )
              if (!patched) return section
              const access = [...(previous?.access ?? []), ...(section.access ?? [])]
              return {
                ...section,
                ...(access.length && { access }),
                artifacts: section.artifacts.map((artifact) => ({
                  ...artifact,
                  provenance: [...artifact.provenance, provenance],
                })),
              }
            }),
          } satisfies Document
        }),
      )
    },
  }
}
