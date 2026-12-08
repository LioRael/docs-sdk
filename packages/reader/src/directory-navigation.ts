import { entityKey, indexDirectory, selectDirectory } from "./directory-sections.js"
export { scopeLabel } from "./directory-sections.js"
import type { Context } from "./semantic.js"
import { documentApplies, type Condition } from "./condition.js"

/** Text for every language, or one text per locale such as `{ "en": "Guides", "fr": "Guides pratiques" }`. */
export type LocalizedText = string | Readonly<Record<string, string>>

/**
 * The text for a locale: its exact locale, then its language (`fr-CA` reads `fr`), then `fallback` (the project's
 * default locale), then the first one given. Plain text reads the same in every locale.
 */
export function localizedText(
  text: LocalizedText,
  locale: string | undefined,
  fallback?: string,
): string {
  if (typeof text === "string") return text
  const language = locale?.split("-")[0]
  for (const key of [locale, language, fallback])
    if (key && Object.hasOwn(text, key)) return text[key]!
  return Object.values(text)[0]!
}

/** Section and folder titles resolved for one locale. */
export const localizedTitles = (
  titles: Readonly<Record<string, LocalizedText>> | undefined,
  locale: string | undefined,
  fallback?: string,
) =>
  titles &&
  Object.fromEntries(
    Object.entries(titles).map(([scope, title]) => [scope, localizedText(title, locale, fallback)]),
  )

/** The document fields navigation needs. Both compiled documents and manifest entries satisfy it. */
export interface NavigableDocument {
  key: string
  route: string
  title: string
  navigationHidden?: boolean
  availability?: Context
  when?: Condition
  identity: { scope: string; id: string; dimensions: Record<string, string> }
}

export interface NavigationItem {
  /** The document entity, shared by all editions. */
  entity: string
  title: string
  route: string
  current: boolean
}
export interface NavigationGroup {
  scope: string
  label: string
  items: NavigationItem[]
}
/**
 * A scope in the navigation tree: its own pages, then the scopes nested in it (`reference/pets` sits under
 * `reference`). `active` marks the scopes on the current page's path. A scope with no pages of its own still appears
 * when scopes nest under it.
 */
export interface NavigationNode {
  scope: string
  label: string
  items: NavigationItem[]
  children: NavigationNode[]
  active: boolean
}
/** Index directory order and edition variants once, then select the closest routes for a page. */
export function createDirectoryNavigation<D extends NavigableDocument>(
  documents: readonly D[],
  scopeOf?: (document: D) => string,
) {
  const editions = indexDirectory(documents)
  return {
    for(current: NavigableDocument, labels?: Record<string, string>, context?: Context) {
      const directory = selectDirectory(
        editions,
        current,
        labels,
        scopeOf,
        context && ((page) => documentApplies(page, context)),
      )
      const { groups } = directory
      const index = groups.findIndex((group) => group.items.some((item) => item.current))
      const group = groups[index]
      const position = group?.items.findIndex((item) => item.current) ?? -1
      const previous = group && (group.items[position - 1] ?? groups[index - 1]?.items.at(-1))
      const next = group && (group.items[position + 1] ?? groups[index + 1]?.items[0])
      return {
        variants: editions.get(entityKey(current)) ?? [current],
        ...directory,
        ...(previous && { previous }),
        ...(next && { next }),
      }
    },
  }
}
