import { documentEntityId, variantId } from "@docs-sdk-dev/core"
import type { Manifest } from "@docs-sdk-dev/core/reader"
import { visitProductDocuments } from "./navigation.js"
import type { RuntimeSearchOptions } from "./runtime.js"

const productMembership = new WeakMap<Manifest, Map<string, Set<string>>>()

/** Constrain a search to variants present in a product of the request's published view. */
export function productSearchOptions(manifest: Manifest, options?: RuntimeSearchOptions) {
  if (options?.product === undefined) return options
  let membership = productMembership.get(manifest)
  if (!membership) {
    const indexed = new Map<string, Set<string>>()
    const variants = new Map(
      manifest.documents.map(({ key, identity }) => [
        key,
        variantId(documentEntityId(identity), identity.dimensions),
      ]),
    )
    visitProductDocuments(manifest.navigationViews ?? [], (product, document) => {
      const variant = variants.get(document)
      if (!variant) return
      const documents = indexed.get(product) ?? new Set<string>()
      documents.add(variant)
      indexed.set(product, documents)
    })
    membership = indexed
    productMembership.set(manifest, membership)
  }
  const documents = membership.get(options.product)
  return {
    ...options,
    acceptDocument(variant: string) {
      return !!documents?.has(variant) && (options.acceptDocument?.(variant) ?? true)
    },
  }
}
