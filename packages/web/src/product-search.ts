import {
  contextualSearch,
  createReader,
  documentEntityId,
  variantId,
  type Manifest,
} from "@docs-sdk-dev/reader"
import { visitProductDocuments } from "./navigation.js"
import type { RuntimeSearchOptions } from "./runtime.js"

const productMembership = new WeakMap<Manifest, Map<string, Set<string>>>()

/** Constrain a search to variants present in a product of the request's published view. */
export function productSearchOptions(manifest: Manifest, options?: RuntimeSearchOptions) {
  if (
    manifest.documents.some(
      (page) => page.contextVariants?.length || page.availability || page.when,
    )
  ) {
    const selector = contextualSearch(
      manifest,
      createReader(manifest, async () => ""),
      options?.context ?? {},
    ).options
    const original = options?.acceptDocument
    options = {
      ...options,
      locale: options?.locale ?? selector.locale,
      acceptDocument: (variant) =>
        selector.acceptDocument(variant) && (original?.(variant) ?? true),
    }
  }
  if (options?.product === undefined) return options
  let membership = productMembership.get(manifest)
  if (!membership) {
    const indexed = new Map<string, Set<string>>()
    const variants = new Map(
      manifest.documents.map(({ key, identity, availability, contextVariants }) => [
        key,
        [
          variantId(documentEntityId(identity), identity.dimensions),
          ...(contextVariants ?? []).map(({ context }) =>
            variantId(documentEntityId(identity), {
              ...identity.dimensions,
              ...context,
              ...availability,
            }),
          ),
        ],
      ]),
    )
    visitProductDocuments(manifest.navigationViews ?? [], (product, document) => {
      const projected = variants.get(document)
      if (!projected) return
      const documents = indexed.get(product) ?? new Set<string>()
      for (const variant of projected) documents.add(variant)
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
