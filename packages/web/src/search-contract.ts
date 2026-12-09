import type { SearchRecord } from "@docs-sdk-dev/core"

export const searchShortcut = "mod+k"

/** The fields the site's search reads, and the weight each counts for, shared by the index and the search box. */
export const searchFields = [
  "title",
  "heading",
  "segmentedLabels",
  "subheadingText",
  "description",
  "text",
] as const
/** A search record as the site indexes it: the page's `tags` frontmatter, when it declares any, narrows results. */
export type SiteSearchRecord = SearchRecord & {
  tags?: readonly string[]
  products?: readonly string[]
  productSections?: readonly string[]
}
/**
 * What the search box can narrow results by, stored in the static index's manifest: the site's top-level sections in
 * navigation order (when there are two or more), labels for those whose navigation label is not the default one for
 * their scope, and every tag pages declare. Absent when there is nothing to narrow by.
 */
export interface SearchFilterOptions {
  sections?: string[]
  labels?: Record<string, string>
  tags?: string[]
}
