import { markdownParser, projectedHeadings, visibleMarkdownText } from "./markdown-parser.js"
import type { Document } from "./model.js"
import { documentEntityId, sectionEntityId, variantId, type Context, type IndexTextCache } from "./semantic.js"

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
  /** Sources of the section's content, for citation checks. */
  sources: string[]
  length: number
  terms: Record<string, number>
  snippet: string
}
export interface SearchIndex {
  schemaVersion: 1
  entries: SearchEntry[]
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

const headingWeight = 3
const descriptionWeight = 2

const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
const segmenters = new Map<string, Intl.Segmenter>()

function segmenterFor(text: string, locale?: string) {
  const language = locale?.toLowerCase().split(/[-_]/)[0]
  const selected = language === "ja" || language === "ko" || language === "zh" ? language
    : /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) ? "ja" : /\p{Script=Hangul}/u.test(text) ? "ko" : "zh"
  let segmenter = segmenters.get(selected)
  if (!segmenter) segmenters.set(selected, segmenter = new Intl.Segmenter(selected, { granularity: "word" }))
  return segmenter
}

/** Insert word boundaries for CJK prose before either search engine builds or queries its index. */
export function segmentSearchText(text: string, locale?: string) {
  if (!cjk.test(text)) return text
  return [...segmenterFor(text, locale).segment(text)].filter(part => part.isWordLike).map(part => part.segment).join(" ")
}

/**
 * Lowercase words of letters and digits in any script. camelCase identifiers also yield their parts, so
 * `defaultOpen` matches both "defaultopen" and "open". Single CJK characters remain searchable.
 */
export function tokenize(text: string, locale?: string): string[] {
  const tokens: string[] = []
  for (const [word] of segmentSearchText(text, locale).matchAll(/[\p{L}\p{N}]+/gu)) {
    const parts = word.split(/(?<=[\p{Ll}\p{N}])(?=\p{Lu})/u)
    for (const token of parts.length > 1 ? [word, ...parts] : [word]) {
      const lower = token.toLowerCase()
      if (lower.length > 1 || cjk.test(lower)) tokens.push(lower)
    }
  }
  return tokens
}

/**
 * Function words per built-in language: articles, pronouns, prepositions, conjunctions, auxiliaries and question
 * words. They say how a question is asked, not what it is about, so a query leaves them out. Negations stay, since
 * they change the meaning, and so does "have", which often means possession ("no component has this ID"). Single letters are never indexed, so they are not listed.
 */
const functionWords: Record<string, ReadonlySet<string>> = {
  en: new Set(("about am an and are as at be been being but by can could did do does doing done for from he her here hers him his how if in into is it its me my of on or our ours she should so than that the their "
    + "theirs them then there these they this those to us was we were what when where which while who whom whose why "
    + "will with would you your yours").split(" ")),
  fr: new Set(("au aux avec ce ces cet cette comment dans de des du elle elles en est et être il ils je la le les leur "
    + "leurs lui ma mais me mes mon nous on ont ou où par pour qu quand que quel quelle quelles quels qui quoi sa se ses "
    + "son sont sur ta te tes ton tu un une vos votre vous").split(" ")),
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
  const meaningful = terms.filter(term => !words.has(term))
  return meaningful.length ? meaningful : terms
}

export type { CodeSearchPolicy } from "@docs-sdk-dev/reader"
import type { CodeSearchPolicy } from "@docs-sdk-dev/reader"

/** Index visible Markdown text and image alternatives. Inline identifiers are searchable in both policies. */
function searchText(markdown: string, code: CodeSearchPolicy, projected?: string) {
  return projected ?? visibleMarkdownText(markdownParser.parse(markdown), code === "include")
}

/** Each section edition with the text search reads from it; one traversal, so both kinds of index see the same text. */
function* searchSections(documents: readonly Document[], code: CodeSearchPolicy, extract: typeof searchText) {
  for (const document of documents) {
    const context = document.identity.dimensions
    for (const [position, section] of document.sections.entries()) {
      const body = section.artifacts.map(artifact => artifact.markdown).join("\n\n")
      const headings = section.artifacts.length === 1 && section.artifacts[0]!.headings
      const projection = headings && projectedHeadings.get(headings)
      const text = extract(body, code, projection && projection.text === body + "\n" ? projection.words[code] : undefined)
      const subheadings = section.artifacts.flatMap(artifact => (artifact.headings ?? []).map(heading => ({ anchor: heading.id, text: heading.text })))
      yield {
        text,
        // A description summarizes the whole page, so it guides page-level questions to the page's first section.
        description: position === 0 ? document.description : undefined,
        base: {
          section: variantId(sectionEntityId(document.identity, section.id), context),
          document: variantId(documentEntityId(document.identity), context),
          route: `${document.route}#${section.id}`, title: document.title, ...(section.title ? { heading: section.title } : {}),
          ...(subheadings.length ? { subheadings } : {}), context,
          sources: [...new Set(section.artifacts.flatMap(artifact => artifact.provenance.map(item => item.source)))].sort(),
        },
        snippet: text.length > 180 ? `${text.slice(0, 177)}…` : text,
      }
    }
  }
}

export function buildSearchIndex(documents: readonly Document[], code: CodeSearchPolicy = "exclude"): SearchIndex {
  return indexSearchRecords(searchRecords(documents, code))
}

export function indexSearchRecords(records: readonly SearchRecord[]): SearchIndex {
  const entries: SearchEntry[] = []
  for (const { text, description, ...base } of records) {
    const terms: Record<string, number> = Object.create(null)
    const add = (value: string, weight: number) => { for (const token of tokenize(value, base.context.locale)) terms[token] = (terms[token] ?? 0) + weight }
    add(text, 1)
    add(`${base.title} ${base.heading ?? ""}`, headingWeight)
    if (description) add(description, descriptionWeight)
    entries.push({ ...base, length: Object.values(terms).reduce((total, count) => total + count, 0), terms })
  }
  return { schemaVersion: 1, entries }
}

/**
 * A section edition's searchable text, for engines that tokenize and score text themselves, such as the site's static
 * search index. It is the same text `buildSearchIndex` counts: the page title, section heading, subheadings, the page
 * description on its first section, and the section's text without code blocks.
 */
export interface SearchRecord extends Omit<SearchEntry, "terms" | "length"> {
  description?: string
  text: string
}
export function searchRecords(documents: readonly Document[], code: CodeSearchPolicy = "exclude"): SearchRecord[] {
  return collectRecords(documents, code, searchText)
}

function collectRecords(documents: readonly Document[], code: CodeSearchPolicy, extract: typeof searchText): SearchRecord[] {
  return [...searchSections(documents, code, extract)].map(({ base, description, text, snippet }) => ({ ...base, ...(description ? { description } : {}), text, snippet }))
}

/** Reuse Markdown text extraction for one previous build. Record metadata always comes from the current documents. */
export function createSearchRecordBuilder(cache?: IndexTextCache) {
  let previous = new Map<string, string>()
  let previousCode: CodeSearchPolicy | undefined
  let reused = 0, parsed = 0
  return {
    stats: () => ({ reused, parsed }),
    records(documents: readonly Document[], code: CodeSearchPolicy = "exclude") {
      const next = new Map<string, string>()
      const records = collectRecords(documents, code, (body, policy, projected) => {
        const key = cache ? JSON.stringify([code, body]) : body
        const cached = next.get(body) ?? (code === previousCode ? previous.get(body) : undefined) ?? cache?.get(key)
        if (cached !== undefined) {
          reused++
          next.set(body, cached)
          return cached
        }
        const text = searchText(body, policy, projected)
        cache?.set(key, text)
        if (projected === undefined) parsed++
        else reused++
        next.set(body, text)
        return text
      })
      previous = next
      previousCode = code
      return records
    },
  }
}

/**
 * The subheading of a result that shares the most words with a query, as search results point at it: whole words
 * count fully, and indexed words starting with a query word of four or more letters count half. None if nothing is shared.
 */
export function closestSubheading(subheadings: SearchEntry["subheadings"], query: string, locale?: string) {
  const words = queryTerms(query, locale)
  const expanded = new Map<string, number>()
  for (const subheading of subheadings ?? []) for (const token of tokenize(subheading.text, locale))
    for (const word of words) if (token === word) expanded.set(token, 1)
      else if (word.length >= prefixLength && token.startsWith(word) && !expanded.has(token)) expanded.set(token, prefixWeight)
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
    const prefix = terms.find(term => term.length >= prefixLength && lower.startsWith(term))
    // Lowercasing can change a word's length; then the whole word is marked.
    if (prefix) ranges.push([start, start + (lower.length === token.length ? prefix.length : token.length)])
  }
  for (const run of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    const words = cjk.test(run[0])
      ? [...segmenterFor(run[0], locale).segment(run[0])].filter(part => part.isWordLike).map(part => [part.segment, part.index] as const)
      : [[run[0], 0] as const]
    for (const [word, offset] of words) {
      const start = run.index + offset
      mark(word, start)
      let position = start
      const parts = word.split(/(?<=[\p{Ll}\p{N}])(?=\p{Lu})/u)
      if (parts.length > 1) for (const part of parts) {
        mark(part, position)
        position += part.length
      }
    }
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
  const locales = [...new Set(index.entries.flatMap(entry => entry.context.locale ? [entry.context.locale] : []))].sort()
  if (locales.length < 2) return new Map()
  const { frequency, count, average } = statistics(index)
  return new Map(locales.map(locale => {
    const entries = index.entries.filter(entry => entry.context.locale === undefined || entry.context.locale === locale)
    const terms = new Set(entries.flatMap(entry => Object.keys(entry.terms)))
    return [locale, { schemaVersion: 1, entries, collection: { entries: count, averageLength: average,
      frequency: Object.fromEntries([...terms].sort().map(term => [term, frequency.get(term)!])) } }]
  }))
}

function statistics(index: SearchIndex) {
  if (index.collection) return { frequency: new Map(Object.entries(index.collection.frequency)), count: index.collection.entries,
    average: index.collection.averageLength }
  const frequency = new Map<string, number>()
  for (const entry of index.entries) for (const term of Object.keys(entry.terms)) frequency.set(term, (frequency.get(term) ?? 0) + 1)
  return { frequency, count: index.entries.length,
    average: index.entries.reduce((total, entry) => total + entry.length, 0) / Math.max(1, index.entries.length) }
}

/** Shared dimensions agree: a page without editions matches any request, a French page does not match an English one. */
const compatible = (entry: Context, request: Context) =>
  Object.entries(request).every(([key, value]) => !(key in entry) || entry[key] === value)

/** Words this long also match indexed words that start with them ("install" finds "installation"), at reduced weight. */
const prefixLength = 4
const prefixWeight = 0.5

/** The subheading sharing the most weight with the expanded query terms; the first wins ties, and none if nothing is shared. */
function closest(subheadings: SearchEntry["subheadings"], expanded: Map<string, number>, locale?: string) {
  let best: { anchor: string; text: string } | undefined
  let bestScore = 0
  for (const subheading of subheadings ?? []) {
    const score = [...new Set(tokenize(subheading.text, locale))].reduce((total, token) => total + (expanded.get(token) ?? 0), 0)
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
  const { frequency, count, average } = statistics(index)
  // Postings: the entries each word appears in, so a query scores only entries that share a word with it.
  const postings = new Map<string, number[]>()
  for (const [position, entry] of index.entries.entries()) for (const term of Object.keys(entry.terms)) {
    const list = postings.get(term)
    if (list) list.push(position)
    else postings.set(term, [position])
  }
  // Sorted vocabulary: the words a prefix expands to are one contiguous run, found by binary search.
  const vocabulary = [...frequency.keys()].sort()
  return {
    query(text: string, options: { context?: Context; limit?: number; offset?: number; acceptDocument?: (variant: string) => boolean } = {}) {
      const terms = queryTerms(text, options.context?.locale)
      // Earlier v1 indexes stored uninterrupted CJK runs as whole terms.
      if (cjk.test(text)) for (const [raw] of text.toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)) {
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
        for (let position = low; position < vocabulary.length && vocabulary[position]!.startsWith(term); position++) {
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
          const df = frequency.get(term)!
          const weight = expanded.get(term)! * Math.log(1 + (count - df + 0.5) / (df + 0.5))
          for (const position of positions) {
            const entry = index.entries[position]!
            const tf = entry.terms[term]!
            const score = weight * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * entry.length / average))
            best.set(position, Math.max(best.get(position) ?? 0, score))
          }
        }
        if (best !== scores) for (const [position, score] of best) scores.set(position, (scores.get(position) ?? 0) + score)
      }
      const scored: { entry: SearchEntry; score: number }[] = []
      for (const position of [...scores.keys()].sort((left, right) => left - right)) {
        const entry = index.entries[position]!
        if (options.acceptDocument && !options.acceptDocument(entry.document)) continue
        if (options.context && !compatible(entry.context, options.context)) continue
        const score = scores.get(position)!
        if (score > 0) scored.push({ entry, score: Number(score.toFixed(4)) })
      }
      scored.sort((left, right) => right.score - left.score || (left.entry.section < right.entry.section ? -1 : 1))
      // Only the returned results need their subheading chosen and their fields copied.
      const offset = options.offset ?? 0
      const results: SearchResult[] = scored.slice(offset, offset + (options.limit ?? 5)).map(({ entry, score }) => {
        const { terms: _terms, length: _length, subheadings, ...rest } = entry
        const best = closest(subheadings, expanded, entry.context.locale)
        return { ...rest, ...(best ? { route: `${entry.route.split("#")[0]}#${best.anchor}`, subheading: best.text } : {}), score }
      })
      return { query: text, terms, results }
    },
  }
}

export interface RetrievalQuestion {
  id: string
  question: string
  context?: Context
  /** Acceptable section entity IDs (without edition); any one in the top k counts as a hit. */
  expect: { section: string | string[]; source?: string }
}
export interface RetrievalDataset { schemaVersion: 1; k?: number; minimumRecall?: number; questions: RetrievalQuestion[] }

/**
 * Deterministic retrieval evaluation: does search put an expected section in the top k, in the asked edition, and
 * does that section cite the expected source? No model judges anything.
 */
export function evaluateRetrieval(dataset: RetrievalDataset, search: ReturnType<typeof createSearch>) {
  const k = dataset.k ?? 3
  const questions = dataset.questions.map(question => {
    const expected = new Set(Array.isArray(question.expect.section) ? question.expect.section : [question.expect.section])
    const { results } = search.query(question.question, { context: question.context, limit: k })
    const position = results.findIndex(result => expected.has(result.section.split("@")[0]!))
    const hit = position === -1 ? undefined : results[position]!
    return {
      id: question.id, rank: hit ? position + 1 : null, hit: !!hit,
      ...(question.expect.source ? { cited: !!hit && hit.sources.includes(question.expect.source) } : {}),
      top: results.map(result => result.section),
    }
  })
  const hits = questions.filter(question => question.hit).length
  const recall = questions.length ? hits / questions.length : 1
  const mrr = questions.length ? questions.reduce((total, question) => total + (question.rank ? 1 / question.rank : 0), 0) / questions.length : 1
  const citations = questions.filter(question => question.cited !== undefined)
  const cited = citations.filter(question => question.cited).length
  const minimumRecall = dataset.minimumRecall ?? 1
  return {
    schemaVersion: 1 as const,
    status: recall >= minimumRecall && cited === citations.length ? "pass" as const : "fail" as const,
    k, minimumRecall, recall: Number(recall.toFixed(4)), mrr: Number(mrr.toFixed(4)),
    citations: { checked: citations.length, correct: cited },
    questions,
  }
}
