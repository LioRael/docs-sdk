import type { NavigableDocument } from "@docs-sdk-dev/reader"
import { documentKey } from "@docs-sdk-dev/reader"

export function localeGroupKey(document: NavigableDocument, localeKey: string) {
  const { [localeKey]: _locale, ...dimensions } = document.identity.dimensions
  return documentKey({ ...document.identity, dimensions })
}

/** The untagged original in a localized family represents its configured default language. */
export function createLocaleResolver(
  documents: readonly NavigableDocument[],
  localeKey: string,
  defaultLocale?: string,
) {
  const originalFamilies = new Set<string>()
  if (defaultLocale) {
    const bare = documents.filter((document) => !document.identity.dimensions[localeKey])
    if (bare.length) {
      const candidates = new Map(
        bare.map((document) => [localeGroupKey(document, localeKey), false]),
      )
      for (const document of documents) {
        const locale = document.identity.dimensions[localeKey]
        if (!locale) continue
        const group = localeGroupKey(document, localeKey)
        if (!candidates.has(group)) continue
        if (locale === defaultLocale) candidates.delete(group)
        else candidates.set(group, true)
      }
      for (const [group, localized] of candidates) if (localized) originalFamilies.add(group)
    }
  }
  return (document: NavigableDocument) =>
    document.identity.dimensions[localeKey] ??
    (originalFamilies.size && originalFamilies.has(localeGroupKey(document, localeKey))
      ? defaultLocale
      : undefined)
}
