import { localeDimension } from "@docs-sdk-dev/reader"
import { DocsError } from "./model.js"
import type { EditionPolicy } from "./editions.js"
import type { SemanticIndex } from "./semantic.js"

/**
 * The state of one translation, as Lenso Docs' translation report gives it: for each original in the default locale,
 * each other locale the site offers is `missing`, `untracked` (it exists but names no revision it was made from),
 * `stale` (the original changed since) or `current`. `revision` is the original's current authored revision: the
 * value to record as `translatedFrom` once the translation has been reviewed.
 */
export interface TranslationRow {
  document: string
  /** The original edition's variant ID. */
  original: string
  originalLocale?: string
  locale: string
  /** The other dimensions both editions share, such as the version. */
  context: Record<string, string>
  status: "missing" | "untracked" | "stale" | "current"
  revision: string
  /** The translated edition's variant ID, when it exists. */
  translation?: string
}
export interface TranslationReport {
  defaultLocale?: string
  locales: string[]
  rows: TranslationRow[]
  summary: Record<TranslationRow["status"], number>
}

/**
 * Report every translation the project should have. Locales come from `policy.locales`, or else from the locales the
 * scope publishes. Filter with `scope` (and its nested scopes), `locale` and `version`.
 */
export function translationReport(
  index: SemanticIndex,
  policy: EditionPolicy,
  filter: { scope?: string; locale?: string; version?: string } = {},
  localeFor?: (
    scope: string,
    id: string,
  ) => { default?: string; values?: readonly string[] } | undefined,
): TranslationReport {
  if (!policy.defaultLocale && !localeFor)
    throw new DocsError(
      "DOCS_PROJECT_INVALID",
      "A translation report needs editions.defaultLocale or an inherited locale default.",
      { field: "editions.defaultLocale" },
    )
  const localeKey = localeDimension(policy)
  const defaults = new Set<string>()
  const documents = index.entities.filter((entity) => entity.type === "document")
  const scopeOf = (id: string) => id.slice("document:".length, id.lastIndexOf("/"))
  const published = new Map<string, Set<string>>()
  for (const entity of documents)
    for (const variant of entity.variants) {
      const locale = variant.context[localeKey]
      if (!locale) continue
      const scope = scopeOf(entity.id)
      const locales = published.get(scope) ?? new Set<string>()
      locales.add(locale)
      published.set(scope, locales)
    }
  const rows: TranslationRow[] = []
  for (const entity of documents) {
    const scope = scopeOf(entity.id)
    if (filter.scope && scope !== filter.scope && !scope.startsWith(`${filter.scope}/`)) continue
    const local = localeFor?.(scope, entity.id.slice(entity.id.lastIndexOf("/") + 1))
    const defaultLocale = local?.default ?? policy.defaultLocale
    if (!defaultLocale) continue
    defaults.add(defaultLocale)
    const targets = (local?.values ?? policy.locales ?? [...(published.get(scope) ?? [])]).filter(
      (locale) => locale !== defaultLocale,
    )
    for (const original of entity.variants.filter(
      (variant) => variant.context[localeKey] === defaultLocale,
    )) {
      const { [localeKey]: _locale, ...context } = original.context
      if (filter.version && context.version !== filter.version) continue
      const revision = (original.data as { authored?: string }).authored ?? ""
      for (const locale of targets) {
        if (filter.locale && locale !== filter.locale) continue
        const translated = entity.variants.find(
          (variant) =>
            variant.context[localeKey] === locale &&
            Object.keys(variant.context).length === Object.keys(original.context).length &&
            Object.entries(context).every(([key, value]) => variant.context[key] === value),
        )
        const recorded = (translated?.data as { translation?: { revision?: string } } | undefined)
          ?.translation?.revision
        const status = !translated
          ? "missing"
          : recorded === undefined
            ? "untracked"
            : recorded === revision
              ? "current"
              : "stale"
        rows.push({
          document: entity.id,
          ...(local && { originalLocale: defaultLocale }),
          original: original.variantId,
          locale,
          context,
          status,
          revision,
          ...(translated ? { translation: translated.variantId } : {}),
        })
      }
    }
  }
  rows.sort((left, right) =>
    left.document < right.document
      ? -1
      : left.document > right.document
        ? 1
        : left.original < right.original
          ? -1
          : left.original > right.original
            ? 1
            : left.locale < right.locale
              ? -1
              : 1,
  )
  const summary = { missing: 0, untracked: 0, stale: 0, current: 0 }
  for (const row of rows) summary[row.status]++
  const locales = [...new Set(rows.map((row) => row.locale))].sort()
  const defaultLocale = defaults.size === 1 ? [...defaults][0] : policy.defaultLocale
  return { ...(defaultLocale && { defaultLocale }), locales, rows, summary }
}
