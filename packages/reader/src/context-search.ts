import { localeDimension } from "./dimensions.js"
import type { createReader, Manifest } from "./document-reader.js"
import { documentEntityId, variantId, type Context } from "./semantic.js"

type Reader = ReturnType<typeof createReader>
type Page = Manifest["documents"][number]
const indexes = new WeakMap<Manifest, Map<string, Page>>()

/** Filter ranked sections by the Reader's choice for their logical document. */
export function contextualSearch(
  manifest: Manifest,
  reader: Reader,
  requested: Context,
  from?: Page,
  remembered: Context = {},
) {
  let documents = indexes.get(manifest)
  if (!documents) {
    documents = new Map(
      manifest.documents.map((page) => [
        variantId(documentEntityId(page.identity), page.identity.dimensions),
        page,
      ]),
    )
    indexes.set(manifest, documents)
  }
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
        return !!page && resolution(page).document?.key === page.key
      },
    },
  }
}
