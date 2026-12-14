import type { createReader, Manifest } from "@docs-sdk-dev/reader"
import { matchedRanges, queryTerms, tokenize } from "@docs-sdk-dev/reader/search"

type Page = Manifest["documents"][number]
type Section = Page["sections"][number]
const cap = 1600

/** Prefer a passage with several distinct matching terms over a heading sharing one common word. */
function evidenceOffset(
  markdown: string,
  query: string,
  locale?: string,
  headings?: Section["headingRanges"],
) {
  const ranges = matchedRanges(markdown, query, locale)
  const boundaries = headings?.map(([start]) => start).sort((a, b) => a - b) ?? []
  const counts = new Map<string, number>()
  let boundary = 0
  let first = 0,
    score = 0,
    best = 0
  let offset: number | undefined
  const key = ([start, end]: [number, number]) => markdown.slice(start, end).toLowerCase()
  for (const range of ranges) {
    const word = key(range)
    const count = counts.get(word) ?? 0
    counts.set(word, count + 1)
    if (!count) score += word.length
    // Never combine a generic heading with evidence belonging to the next subsection.
    while (boundary < boundaries.length && boundaries[boundary]! <= range[0]) boundary++
    const start = Math.max(range[0] - 240, boundaries[boundary - 1] ?? 0)
    while (ranges[first]![0] < start) {
      const old = key(ranges[first++]!)
      const remaining = counts.get(old)! - 1
      counts.set(old, remaining)
      if (!remaining) score -= old.length
    }
    if (score > best) {
      best = score
      offset = ranges[first]![0]
    }
  }
  return offset
}

function clip(markdown: string, offset: number) {
  if (markdown.length <= cap) return { markdown, truncated: false }
  let start = offset < cap - 240 ? 0 : offset - 400
  if (start) {
    const line = markdown.lastIndexOf("\n", start)
    if (line >= start - 200) start = line + 1
    if (/[\uDC00-\uDFFF]/.test(markdown[start]!)) start--
  }
  let end = Math.min(markdown.length, start + cap)
  if (end < markdown.length && /[\uD800-\uDBFF]/.test(markdown[end - 1]!)) end--
  return { markdown: markdown.slice(start, end), truncated: start > 0 || end < markdown.length }
}

/** A code-style name in the query is stronger evidence than its word pieces elsewhere. */
function namesSymbol(title: string, query: string) {
  if (!/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(title)) return false
  if (query.includes("`" + title + "`")) return true
  return (
    /[\p{Ll}\p{N}][\p{Lu}]/u.test(title) &&
    (query.match(/[\p{L}\p{N}_$]+/gu)?.includes(title) ?? false)
  )
}

/** Use the same selected projection for scoring, reading and the returned citation. */
export async function readContextExcerpt(
  reader: ReturnType<typeof createReader>,
  page: Page,
  section: Section,
  query: string,
  hint?: string,
  locale?: string,
) {
  const index = section.headings?.findIndex(({ id }) => id === hint) ?? -1
  // Exact symbols and exact heading queries should stay on the matching heading whether it
  // is stored as its own file or as a validated range in the section. Partial matches can
  // still search other passages for stronger evidence.
  let direct = !!hint && (!section.headingRanges || index < 0)
  const heading = section.headings?.[index]?.text
  if (!direct && heading) {
    const title = new Set(tokenize(heading, locale))
    const terms = queryTerms(query, locale)
    direct =
      namesSymbol(heading, query) || (terms.length > 0 && terms.every((term) => title.has(term)))
  }
  const read = await reader.read(page, section.id, direct ? hint : undefined)
  if (!read) return null
  const text = read.markdown
  const at = evidenceOffset(text, query, locale, direct ? undefined : section.headingRanges)
  if (direct) return { ...clip(text, at ?? 0), heading: hint }
  const ranges = section.headingRanges
  let selected = index
  if (ranges && at !== undefined) {
    selected = -1
    for (const [i, [start, end]] of ranges.entries()) if (start <= at && end > at) selected = i
  }
  const range = ranges?.[selected]
  if (range) {
    const [start, end] = range
    return {
      ...clip(text.slice(start, end).trim() + "\n", (at ?? start) - start),
      heading: section.headings?.[selected]?.id,
    }
  }
  return { ...clip(text, at ?? 0), heading: undefined }
}
