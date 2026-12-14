import { searchEntryFilter, searchEntryResult } from "./search-view.js"
import type { Condition } from "./condition.js"
import type { Context } from "./semantic.js"

/** One section edition in the search index. Terms are weighted counts; headings and titles count more than body text. */
export interface SearchEntry {
  section: string
  document: string
  route: string
  title: string
  heading?: string
  /** Headings inside the section, so a result can point at the one the query names. */
  subheadings?: { anchor: string; text: string }[]
  context: Context
  /** Preference constraints for this projected result, independent of the document edition. */
  projection?: Context
  when?: Condition
  /** Sources of the section's content, for citation checks. */
  sources: string[]
  /** Limited observations from published static Web markup. */
  origin?: "native-ssr-headings"
  length: number
  terms: Record<string, number>
  snippet: string
}
export interface SearchIndex {
  schemaVersion: 1
  entries: SearchEntry[]
  localeDimension?: string
  /**
   * Statistics of the collection the entries were taken from, when they are a subset of it: BM25 scores depend on how
   * many entries hold each word and on the average entry length, so a subset scores exactly like the whole only with
   * the whole's statistics. Absent for a complete index.
   */
  collection?: { entries: number; averageLength: number; frequency: Record<string, number> }
}
export interface SearchResult extends Omit<SearchEntry, "terms" | "length" | "subheadings"> {
  score: number
  /** The heading inside the section that shares the most words with the query, when one does; `route` then targets it. */
  subheading?: string
}

const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
const segmenters = new Map<string, Intl.Segmenter>()

function segmenterFor(text: string, locale?: string) {
  const language = locale?.toLowerCase().split(/[-_]/)[0]
  const selected =
    language === "ja" || language === "ko" || language === "zh"
      ? language
      : /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)
        ? "ja"
        : /\p{Script=Hangul}/u.test(text)
          ? "ko"
          : "zh"
  let segmenter = segmenters.get(selected)
  if (!segmenter)
    segmenters.set(selected, (segmenter = new Intl.Segmenter(selected, { granularity: "word" })))
  return segmenter
}

/** Insert word boundaries for CJK prose before either search engine builds or queries its index. */
export function segmentSearchText(text: string, locale?: string) {
  if (!cjk.test(text)) return text
  const words: string[] = []
  for (const part of segmenterFor(text, locale).segment(text))
    if (part.isWordLike) words.push(part.segment)
  return words.join(" ")
}

/** Emit the whole word, then any camelCase parts with their original UTF-16 offsets. */
function visitWord(word: string, start: number, visit: (token: string, offset: number) => void) {
  visit(word, start)
  const boundary = /(?<=[\p{Ll}\p{N}])\p{Lu}/gu
  let offset = 0
  for (let match = boundary.exec(word); match; match = boundary.exec(word)) {
    visit(word.slice(offset, match.index), start + offset)
    offset = match.index
  }
  if (offset) visit(word.slice(offset), start + offset)
}

/**
 * Lowercase words of letters and digits in any script. camelCase identifiers also yield their parts, so
 * `defaultOpen` matches both "defaultopen" and "open". Single CJK characters remain searchable.
 */
export function tokenize(text: string, locale?: string): string[] {
  const tokens: string[] = []
  function add(word: string) {
    const lower = word.toLowerCase()
    if (lower.length > 1 || cjk.test(lower)) tokens.push(lower)
  }
  for (const word of segmentSearchText(text, locale).match(/[\p{L}\p{N}]+/gu) ?? [])
    visitWord(word, 0, add)
  return tokens
}

/**
 * Function words per built-in language: articles, pronouns, prepositions, conjunctions, auxiliaries and question
 * words. They say how a question is asked, not what it is about, so a query leaves them out. Negations stay, since
 * they change the meaning, and so does "have", which often means possession ("no component has this ID"). Single letters are never indexed, so they are not listed.
 */
const functionWords: Record<string, ReadonlySet<string>> = {
  en: new Set(
    (
      "about am an and are as at be been being but by can could did do does doing done for from he her here hers him his how if in into is it its me my of on or our ours she should so than that the their " +
      "theirs them then there these they this those to us was we were what when where which while who whom whose why " +
      "will with would you your yours"
    ).split(" "),
  ),
  fr: new Set(
    (
      "au aux avec ce ces cet cette comment dans de des du elle elles en est et être il ils je la le les leur " +
      "leurs lui ma mais me mes mon nous on ont ou où par pour qu quand que quel quelle quelles quels qui quoi sa se ses " +
      "son sont sur ta te tes ton tu un une vos votre vous"
    ).split(" "),
  ),
}

/**
 * The words of a query that carry its meaning: its tokens without the function words of its language. The language
 * is the locale's (`fr-CA` uses `fr`); without a locale it is English, the interface's default, and a language
 * without a built-in list keeps every word. A query of only function words keeps them all, so it still finds something.
 */
export function queryTerms(text: string, locale?: string): string[] {
  const terms = [...new Set(tokenize(text, locale))]
  const words = functionWords[(locale ?? "en").toLowerCase().split(/[-_]/)[0]!]
  if (!words) return terms
  const meaningful = terms.filter((term) => !words.has(term))
  return meaningful.length ? meaningful : terms
}

/**
 * The subheading of a result that shares the most words with a query, as search results point at it: whole words
 * count fully, and indexed words starting with a query word of four or more letters count half. None if nothing is shared.
 */
export function closestSubheading(
  subheadings: SearchEntry["subheadings"],
  query: string,
  locale?: string,
) {
  const words = queryTerms(query, locale)
  const expanded = new Map<string, number>()
  for (const subheading of subheadings ?? [])
    for (const token of tokenize(subheading.text, locale))
      for (const word of words)
        if (token === word) expanded.set(token, 1)
        else if (word.length >= prefixLength && token.startsWith(word) && !expanded.has(token))
          expanded.set(token, prefixWeight)
  return closest(subheadings, expanded, locale)
}

/**
 * Where a query's words appear in a displayed text, as sorted, non-overlapping `[start, end)` offsets, for highlighting
 * a result. Words match as ranking matches them: function words do not count, camelCase parts match on their own, and
 * a query word of four or more letters marks the start of a longer word it prefixes ("valid" in "validation").
 */
export function matchedRanges(text: string, query: string, locale?: string): [number, number][] {
  const terms = queryTerms(query, locale)
  const ranges: [number, number][] = []
  if (!terms.length) return ranges
  const mark = (token: string, start: number) => {
    const lower = token.toLowerCase()
    if (lower.length < 2 && !cjk.test(lower)) return
    if (terms.includes(lower)) return void ranges.push([start, start + token.length])
    const prefix = terms.find((term) => term.length >= prefixLength && lower.startsWith(term))
    // Lowercasing can change a word's length; then the whole word is marked.
    if (prefix)
      ranges.push([start, start + (lower.length === token.length ? prefix.length : token.length)])
  }
  for (const run of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    if (!cjk.test(run[0])) visitWord(run[0], run.index, mark)
    else
      for (const part of segmenterFor(run[0], locale).segment(run[0]))
        if (part.isWordLike) visitWord(part.segment, run.index + part.index, mark)
  }
  ranges.sort((left, right) => left[0] - right[0] || right[1] - left[1])
  const merged: [number, number][] = []
  for (const range of ranges) {
    const last = merged.at(-1)
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1])
    else merged.push([...range])
  }
  return merged
}

/**
 * One index per locale for sites with two or more: a locale's index keeps its own entries and those without a locale,
 * which are exactly the entries a search in that locale can return. Empty for sites with fewer locales.
 */
export function splitSearchIndex(index: SearchIndex): Map<string, SearchIndex> {
  const localeKey = index.localeDimension ?? "locale"
  const locales = new Set<string>()
  for (const entry of index.entries) {
    const locale = entry.context[localeKey]
    if (locale) locales.add(locale)
  }
  if (locales.size < 2) return new Map()
  const collection = index.collection ?? statistics(index.entries)
  return new Map(
    [...locales].sort().map((locale) => {
      const entries = index.entries.filter(
        (entry) => entry.context[localeKey] === undefined || entry.context[localeKey] === locale,
      )
      const terms = new Set<string>()
      for (const entry of entries) for (const term of Object.keys(entry.terms)) terms.add(term)
      return [
        locale,
        {
          schemaVersion: 1,
          entries,
          ...(index.localeDimension && { localeDimension: index.localeDimension }),
          collection: {
            entries: collection.entries,
            averageLength: collection.averageLength,
            frequency: Object.fromEntries(
              [...terms].sort().map((term) => [term, collection.frequency[term]!]),
            ),
          },
        },
      ]
    }),
  )
}

function averageLength(entries: SearchEntry[]) {
  return entries.reduce((total, entry) => total + entry.length, 0) / Math.max(1, entries.length)
}

function statistics(entries: SearchEntry[]) {
  const frequency = Object.create(null) as Record<string, number>
  for (const entry of entries)
    for (const term of Object.keys(entry.terms)) frequency[term] = (frequency[term] ?? 0) + 1
  return { frequency, entries: entries.length, averageLength: averageLength(entries) }
}

export interface SearchQueryOptions {
  context?: Context
  locale?: string
  limit?: number
  offset?: number
  /** Prefer an exact config/document filename in titles and visible previews. */
  preferFileReferences?: boolean
  /** Distinguish direct how-to questions from diagnostic lookups. */
  preferQueryIntent?: boolean
  acceptDocument?: (variant: string) => boolean
}

/** Words this long also match indexed words that start with them ("install" finds "installation"), at reduced weight. */
const prefixLength = 4
const prefixWeight = 0.5

// Keep config/content paths intact for intent such as content/value.json. Ordinary prose,
// package names and JS product names (Next.js) continue through the existing word ranking.
function fileReferences(text: string) {
  const matches = text.match(
    /(?<![\p{L}\p{N}_.@/-])(?:[\p{L}\p{N}_@.-]+\/)*[\p{L}\p{N}_@-][\p{L}\p{N}_@.-]*\.(?:jsonc?|ya?ml|toml|mdx?)(?![\p{L}\p{N}_@/-]|\.[\p{L}\p{N}_@-])/giu,
  )
  return matches
    ? [...new Set(matches.map((match) => match.toLowerCase().replace(/^\.\//, "")))]
    : []
}

const diagnosticHeading = /^DOCS_[A-Z0-9_]+$/

function retrievalIntent(text: string) {
  const codes = new Set(text.toUpperCase().match(/\bDOCS_[A-Z0-9_]+\b/g))
  const asksHow = /\bhow\s+(?:(?:do|can|should)\s+(?:i|we|you)|to)\b|如何|怎么|怎样/iu
  const hasFault =
    /\b(?:errors?|fail(?:s|ed|ing|ure)?|invalid|mismatch(?:ed)?|reject(?:ed|s|ion)?|troubleshoot(?:ing)?|fix|recover(?:y)?|missing|broken|cannot|can't)\b|报错|错误|失败|不匹配|无效|拒绝|排查|修复|出错|无法|不能|缺失|不是有效|怎么修|如何修/iu
  return { codes, howTo: !codes.size && asksHow.test(text) && !hasFault.test(text) }
}

/** The subheading sharing the most weight with the expanded query terms; the first wins ties, and none if nothing is shared. */
function closest(
  subheadings: SearchEntry["subheadings"],
  expanded: Map<string, number>,
  locale?: string,
) {
  let best: { anchor: string; text: string } | undefined
  let bestScore = 0
  for (const subheading of subheadings ?? []) {
    const score = [...new Set(tokenize(subheading.text, locale))].reduce(
      (total, token) => total + (expanded.get(token) ?? 0),
      0,
    )
    if (score > bestScore) [best, bestScore] = [subheading, score]
  }
  return best
}

/**
 * BM25 ranking over section editions (k1 1.2, b 0.75), filtered to editions compatible with the context. A query
 * ranks with its `queryTerms`, so function words of its locale's language do not count. Prefix matches stand in for
 * stemming. Ties break by section ID so results are stable.
 */
export function createSearch(index: SearchIndex) {
  const localeKey = index.localeDimension ?? "locale"
  const { collection, entries } = index
  const count = collection?.entries ?? entries.length
  const average = collection?.averageLength ?? averageLength(entries)
  // Postings: the entries each word appears in, so a query scores only entries that share a word with it.
  const postings = new Map<string, number[]>()
  for (const [position, entry] of entries.entries())
    for (const term of Object.keys(entry.terms)) {
      const list = postings.get(term)
      if (list) list.push(position)
      else postings.set(term, [position])
    }
  // Sorted vocabulary: the words a prefix expands to are one contiguous run, found by binary search.
  const vocabulary = (collection ? Object.keys(collection.frequency) : [...postings.keys()]).sort()
  return {
    query(text: string, options: SearchQueryOptions = {}) {
      const terms = queryTerms(text, options.locale ?? options.context?.[localeKey])
      // Earlier v1 indexes stored uninterrupted CJK runs as whole terms.
      if (cjk.test(text))
        for (const [raw] of text.toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)) {
          if (cjk.test(raw) && postings.has(raw) && !terms.includes(raw)) terms.push(raw)
        }
      // Each query word expands to itself (weight 1) and longer indexed words it prefixes (prefixWeight), keeping the best.
      // A word counts once per entry, at its best match: a page with "read", "reads" and "reader" does not score
      // "read" three times.
      const expanded = new Map<string, number>()
      const groups: string[][] = []
      for (const term of terms) {
        expanded.set(term, 1)
        const group = [term]
        groups.push(group)
        if (term.length < prefixLength) continue
        let low = 0
        let high = vocabulary.length
        while (low < high) {
          const middle = (low + high) >> 1
          if (vocabulary[middle]! < term) low = middle + 1
          else high = middle
        }
        for (
          let position = low;
          position < vocabulary.length && vocabulary[position]!.startsWith(term);
          position++
        ) {
          const candidate = vocabulary[position]!
          if (candidate !== term) {
            expanded.set(candidate, Math.max(expanded.get(candidate) ?? 0, prefixWeight))
            group.push(candidate)
          }
        }
      }
      const scores = new Map<number, number>()
      // Visit only postings that contain each expanded term. Within a query word only its best match counts.
      for (const [groupIndex, group] of groups.entries()) {
        const best = groupIndex === 0 ? scores : new Map<number, number>()
        for (const term of group) {
          const positions = postings.get(term)
          if (!positions) continue
          // A full index already has the document frequency in the posting list.
          const df = collection ? collection.frequency[term]! : positions.length
          const weight = expanded.get(term)! * Math.log(1 + (count - df + 0.5) / (df + 0.5))
          for (const position of positions) {
            const entry = entries[position]!
            const tf = entry.terms[term]!
            const score =
              (weight * (tf * 2.2)) / (tf + 1.2 * (0.25 + (0.75 * entry.length) / average))
            best.set(position, Math.max(best.get(position) ?? 0, score))
          }
        }
        if (best !== scores)
          for (const [position, score] of best)
            scores.set(position, (scores.get(position) ?? 0) + score)
      }
      const files = options.preferFileReferences ? fileReferences(text) : []
      const intent = options.preferQueryIntent ? retrievalIntent(text) : undefined
      const accepts = searchEntryFilter(options)
      const scored: { entry: SearchEntry; score: number; exactDiagnostic: boolean }[] = []
      for (const position of [...scores.keys()].sort((left, right) => left - right)) {
        const entry = entries[position]!
        if (!accepts(entry)) continue
        let score = scores.get(position)!
        if (files.length) {
          const preview = `${entry.title} ${entry.heading ?? ""} ${entry.snippet}`.toLowerCase()
          // Most candidates share the words but not the literal path. Avoid parsing those previews.
          const observed = files.some((file) => preview.includes(file))
            ? fileReferences(preview)
            : []
          // One bounded bonus, even when a query repeats the same path or a hit names multiple files.
          if (
            files.some((file) =>
              observed.some((target) => target === file || target.endsWith(`/${file}`)),
            )
          )
            score += 4
        }
        const heading = entry.heading
        const diagnostic = !!(intent && heading && diagnosticHeading.test(heading))
        // A diagnostic remains available even when a direct how-to favors procedure text.
        if (diagnostic && intent?.howTo) score *= 0.45
        if (score > 0)
          scored.push({
            entry,
            score: Number(score.toFixed(4)),
            exactDiagnostic: !!(diagnostic && heading && intent?.codes.has(heading)),
          })
      }
      scored.sort(
        (left, right) =>
          Number(right.exactDiagnostic) - Number(left.exactDiagnostic) ||
          right.score - left.score ||
          (left.entry.section < right.entry.section ? -1 : 1),
      )
      // Only the returned results need their subheading chosen and their fields copied.
      const offset = options.offset ?? 0
      const results: SearchResult[] = scored
        .slice(offset, offset + (options.limit ?? 5))
        .map(({ entry, score }) =>
          searchEntryResult(
            entry,
            score,
            closest(entry.subheadings, expanded, entry.context[localeKey]),
          ),
        )
      return { query: text, terms, results }
    },
  }
}
