/**
 * Where a presentation item appears in a Web page. Published Markdown, Reader and agent output keep document content
 * in reading order, so moving an item never removes content from them.
 */
export type PresentationRegion =
  | "article.header"
  | "article.before"
  | "article.after"
  | "outline.before"
  | "outline.after"
  | "content"

export const presentationRegions: readonly PresentationRegion[] = [
  "article.header",
  "article.before",
  "article.after",
  "outline.before",
  "outline.after",
  "content",
]

/** How and where one document presentation item is shown. Every field is optional and inherits from earlier layers. */
export interface PresentationItemSetting {
  /** Where the item appears. `content` places it before or after a named section. */
  region?: PresentationRegion
  /** A built-in display (`buttons`, `list`, `inline`, `properties`, `tags`, `text`) or a theme renderer name. */
  variant?: string
  /** Position within the region. Items without an order follow ordered items in declaration order. */
  order?: number
  /** The custom metadata field holding the item's data. Defaults to the item ID. */
  field?: string
  /** A short heading shown above the item in outline regions. */
  label?: string
  /** A document section this item stands for on the Web. The section stays in Markdown, Reader and agent output. */
  replaces?: string
  /** With region `content`, the section the item precedes. */
  before?: string
  /** With region `content`, the section the item follows. */
  after?: string
}

/** Presentation items by stable ID. `false` hides an inherited item. */
export type PresentationItems = Readonly<Record<string, PresentationItemSetting | false>>

const itemName = /^[A-Za-z][A-Za-z0-9_.-]*$/
const settingFields = new Set([
  "region",
  "variant",
  "order",
  "field",
  "label",
  "replaces",
  "before",
  "after",
])
const text = (value: unknown): value is string => typeof value === "string" && !!value.trim()
const name = (value: unknown): value is string =>
  typeof value === "string" && itemName.test(value) && value !== "constructor"

/** Return why a presentation item setting is invalid, or undefined when it is valid. */
export function presentationItemProblem(id: string, setting: unknown): string | undefined {
  if (!name(id)) return `Item ID ${JSON.stringify(id)} must start with a letter.`
  if (setting === false) return
  if (!setting || typeof setting !== "object" || Array.isArray(setting))
    return `Item ${id} must be false or an object.`
  const value = setting as Record<string, unknown>
  const unknown = Object.keys(value).find((key) => !settingFields.has(key))
  if (unknown) return `Item ${id} has an unknown field ${unknown}.`
  if (
    value.region !== undefined &&
    !presentationRegions.includes(value.region as PresentationRegion)
  )
    return `Item ${id} uses an unknown region. Use one of ${presentationRegions.join(", ")}.`
  for (const key of ["variant", "field"] as const)
    if (value[key] !== undefined && !name(value[key]))
      return `Item ${id} needs a ${key} name that starts with a letter.`
  for (const key of ["label", "replaces", "before", "after"] as const)
    if (value[key] !== undefined && !text(value[key])) return `Item ${id} needs a non-empty ${key}.`
  if (value.order !== undefined && !(typeof value.order === "number" && isFinite(value.order)))
    return `Item ${id} needs a finite order.`
  if (value.before !== undefined && value.after !== undefined)
    return `Item ${id} can name before or after, not both.`
  if ((value.before !== undefined || value.after !== undefined) && value.region !== "content")
    return `Item ${id} names a section position, so set region to content.`
}

export function validPresentationItems(value: unknown): value is PresentationItems {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(([id, setting]) => !presentationItemProblem(id, setting))
  )
}

/**
 * Merge presentation layers from broadest to most specific. Fields of the same item merge, `false` hides the item,
 * and a later object after `false` starts again from the item's defaults.
 */
export function mergePresentationItems(
  ...layers: readonly (PresentationItems | undefined)[]
): PresentationItems | undefined {
  let merged: Record<string, PresentationItemSetting | false> | undefined
  for (const layer of layers) {
    if (!layer) continue
    merged ??= {}
    for (const [id, setting] of Object.entries(layer)) {
      if (setting === undefined) continue
      const previous = merged[id]
      merged[id] = setting === false ? false : previous ? { ...previous, ...setting } : setting
    }
  }
  return merged
}
