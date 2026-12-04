import { selectContextProjection } from "./condition.js"
import { localeDimension } from "./dimensions.js"
import type { createReader, Manifest } from "./document-reader.js"
import { documentEntityId, variantId, type Context } from "./semantic.js"

type Reader = ReturnType<typeof createReader>
type Page = Manifest["documents"][number]
const indexes = new WeakMap<
  Manifest,
  {
    documents: Map<string, Page>
    projections: Map<string, Context>
  }
>()

/** Filter ranked sections by the Reader's choice for their logical document. */
export function contextualSearch(
  manifest: Manifest,
  reader: Reader,
  requested: Context,
  from?: Page,
  remembered: Context = {},
) {
  let index = indexes.get(manifest)
  if (!index) {
    const documents = new Map<string, Page>()
    const projections = new Map<string, Context>()
    for (const page of manifest.documents) {
      const id = documentEntityId(page.identity)
      const edition = page.identity.dimensions
      const selectors = [
        page.contextDefaults,
        ...(page.contextVariants ?? []).map(({ context }) => context),
      ]
      const hasEmptyVariant = page.contextVariants?.some(
        ({ context }) => !Object.keys(context).length,
      )
      for (const [position, selector] of selectors.entries()) {
        const key = variantId(
          id,
          position || hasEmptyVariant ? { ...edition, ...selector, ...page.availability } : edition,
        )
        documents.set(key, page)
        if (selector) projections.set(key, selector)
      }
    }
    indexes.set(manifest, (index = { documents, projections }))
  }
  const { documents, projections } = index
  const origin =
    manifest.dimensionDeclarations?.length && from
      ? reader.context(from.identity, { edition: from.identity.dimensions })
      : undefined
  const local = new Map(
    origin?.definitions
      .filter((axis) => axis.owner.kind !== "project")
      .map((axis) => [axis.name, axis.id]),
  )
  const choices = new Map<string, ReturnType<Reader["context"]>>()
  function resolution(page: Page) {
    const id = documentEntityId(page.identity)
    let result = choices.get(id)
    if (!result) {
      let context = requested
      if (local.size || Object.keys(remembered).length) {
        const visible = reader.context(page.identity).definitions
        const inherited = Object.fromEntries(
          visible
            .filter((axis) => Object.hasOwn(remembered, axis.id))
            .map((axis) => [axis.name, remembered[axis.id]!]),
        )
        context = {
          ...inherited,
          ...Object.fromEntries(
            Object.entries(requested).filter(
              ([name]) => !local.has(name) || visible.some((axis) => axis.id === local.get(name)),
            ),
          ),
        }
      }
      result = reader.context(page.identity, {
        requested: context,
        ...(from &&
          documentEntityId(from.identity) === id && { edition: from.identity.dimensions }),
      })
      choices.set(id, result)
    }
    return result
  }
  return {
    documents,
    choices,
    options: {
      locale: requested[localeDimension(manifest.dimensionPolicy)],
      acceptDocument(variant: string) {
        const page = documents.get(variant)
        if (!page) return false
        const selected = resolution(page)
        return (
          selected.document?.key === page.key &&
          projections.get(variant) ===
            (selectContextProjection(
              page.contextVariants ?? [],
              selected.effective,
              page.contextDefaults,
            )?.context ?? page.contextDefaults)
        )
      },
    },
  }
}
