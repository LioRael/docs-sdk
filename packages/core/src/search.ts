import { semanticOutline } from "@docs-sdk-dev/reader"
import { markdownParser, projectedHeadings, visibleMarkdownText } from "./markdown-parser.js"
import type { Document } from "./model.js"
import {
  documentEntityId,
  sectionEntityId,
  variantId,
  type Context,
  type IndexTextCache,
} from "./semantic.js"

export * from "@docs-sdk-dev/reader/search"
import {
  tokenize,
  createSearch,
  type SearchEntry,
  type SearchIndex,
} from "@docs-sdk-dev/reader/search"

const headingWeight = 3
const descriptionWeight = 2

export type { CodeSearchPolicy } from "@docs-sdk-dev/reader"
import type { CodeSearchPolicy } from "@docs-sdk-dev/reader"

/** Index visible Markdown text and image alternatives. Inline identifiers are searchable in both policies. */
function searchText(markdown: string, code: CodeSearchPolicy, projected?: string) {
  return projected ?? visibleMarkdownText(markdownParser.parse(markdown), code === "include")
}

/** Each section edition with the text search reads from it; one traversal, so both kinds of index see the same text. */
function* searchSections(
  documents: readonly Document[],
  code: CodeSearchPolicy,
  extract: typeof searchText,
) {
  for (const source of documents) {
    const hasEmptyVariant = source.contextVariants?.some(
      ({ context }) => !Object.keys(context).length,
    )
    yield* searchProjection(source, code, extract, source.contextDefaults, !!hasEmptyVariant)
    for (const { document, context } of source.contextVariants ?? [])
      yield* searchProjection(document, code, extract, context, true)
  }
}
function* searchProjection(
  document: Document,
  code: CodeSearchPolicy,
  extract: typeof searchText,
  projection: Context | undefined,
  alternative: boolean,
) {
  const context = { ...document.identity.dimensions, ...projection, ...document.availability }
  const citation = alternative ? context : document.identity.dimensions
  const required =
    projection || document.availability ? { ...projection, ...document.availability } : undefined
  const outline = new Map<string, { anchor: string; text: string }[]>()
  for (const { anchor, text, section } of semanticOutline(document)) {
    if (anchor === section) continue
    const entries = outline.get(section)
    if (entries) entries.push({ anchor, text })
    else outline.set(section, [{ anchor, text }])
  }
  for (const [position, section] of document.sections.entries()) {
    const body = section.artifacts.map((artifact) => artifact.markdown).join("\n\n")
    const headings = section.artifacts.length === 1 && section.artifacts[0]!.headings
    const projection = headings && projectedHeadings.get(headings)
    const text = extract(
      body,
      code,
      projection && projection.text === body + "\n" ? projection.words[code] : undefined,
    )
    const contributions = section.artifacts.flatMap((artifact) => artifact.outline ?? [])
    const subheadings = outline.get(section.id)
    const labels = contributions.flatMap((item) => (item.text ? [item.text] : []))
    yield {
      text: labels.length ? [text, ...labels].join(" ") : text,
      // A description summarizes the whole page, so it guides page-level questions to the page's first section.
      description: position === 0 ? document.description : undefined,
      base: {
        section: variantId(sectionEntityId(document.identity, section.id), citation),
        document: variantId(documentEntityId(document.identity), citation),
        route: `${document.route}#${section.id}`,
        title: document.title,
        ...(section.title ? { heading: section.title } : {}),
        ...(subheadings?.length ? { subheadings } : {}),
        context,
        ...(required && { projection: required }),
        ...(document.when && { when: document.when }),
        sources: [
          ...new Set(
            section.artifacts.flatMap((artifact) => artifact.provenance.map((item) => item.source)),
          ),
        ].sort(),
      },
      snippet: text.length > 180 ? `${text.slice(0, 177)}…` : text,
    }
  }
}

export function buildSearchIndex(
  documents: readonly Document[],
  code: CodeSearchPolicy = "exclude",
  localeKey = "locale",
): SearchIndex {
  return indexSearchRecords(searchRecords(documents, code), localeKey)
}

export function indexSearchRecords(
  records: readonly SearchRecord[],
  localeKey = "locale",
): SearchIndex {
  const entries: SearchEntry[] = []
  for (const { text, description, ...base } of records) {
    const terms: Record<string, number> = Object.create(null)
    const add = (value: string, weight: number) => {
      for (const token of tokenize(value, base.context[localeKey]))
        terms[token] = (terms[token] ?? 0) + weight
    }
    add(text, 1)
    add(`${base.title} ${base.heading ?? ""}`, headingWeight)
    if (description) add(description, descriptionWeight)
    entries.push({
      ...base,
      length: Object.values(terms).reduce((total, count) => total + count, 0),
      terms,
    })
  }
  return {
    schemaVersion: 1,
    entries,
    ...(localeKey !== "locale" && { localeDimension: localeKey }),
  }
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
export function searchRecords(
  documents: readonly Document[],
  code: CodeSearchPolicy = "exclude",
): SearchRecord[] {
  return collectRecords(documents, code, searchText)
}

function collectRecords(
  documents: readonly Document[],
  code: CodeSearchPolicy,
  extract: typeof searchText,
): SearchRecord[] {
  return [...searchSections(documents, code, extract)].map(
    ({ base, description, text, snippet }) => ({
      ...base,
      ...(description ? { description } : {}),
      text,
      snippet,
    }),
  )
}

/** Reuse Markdown text extraction for one previous build. Record metadata always comes from the current documents. */
export function createSearchRecordBuilder(cache?: IndexTextCache) {
  let previous = new Map<string, string>()
  let previousCode: CodeSearchPolicy | undefined
  let reused = 0,
    parsed = 0
  return {
    stats: () => ({ reused, parsed }),
    records(documents: readonly Document[], code: CodeSearchPolicy = "exclude") {
      const next = new Map<string, string>()
      const records = collectRecords(documents, code, (body, policy, projected) => {
        const key = cache ? JSON.stringify([code, body]) : body
        const cached =
          next.get(body) ??
          (code === previousCode ? previous.get(body) : undefined) ??
          cache?.get(key)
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

export interface RetrievalQuestion {
  id: string
  question: string
  context?: Context
  /** Acceptable section entity IDs (without edition); any one in the top k counts as a hit. */
  expect: {
    section: string | string[]
    source?: string
    answer?: { contains: string[]; citations?: string[] }
  }
}
export interface RetrievalDataset {
  schemaVersion: 1
  k?: number
  minimumRecall?: number
  questions: RetrievalQuestion[]
}

/**
 * Deterministic retrieval evaluation: does search put an expected section in the top k, in the asked edition, and
 * does that section cite the expected source? No model judges anything.
 */
export function evaluateRetrieval(
  dataset: RetrievalDataset,
  search: ReturnType<typeof createSearch>,
) {
  const k = dataset.k ?? 3
  const questions = dataset.questions.map((question) => {
    const expected = new Set(
      Array.isArray(question.expect.section) ? question.expect.section : [question.expect.section],
    )
    const { results } = search.query(question.question, { context: question.context, limit: k })
    const position = results.findIndex((result) => expected.has(result.section.split("@")[0]!))
    const hit = position === -1 ? undefined : results[position]!
    return {
      id: question.id,
      rank: hit ? position + 1 : null,
      hit: !!hit,
      ...(question.expect.source
        ? { cited: !!hit && hit.sources.includes(question.expect.source) }
        : {}),
      top: results.map((result) => result.section),
    }
  })
  const hits = questions.filter((question) => question.hit).length
  const recall = questions.length ? hits / questions.length : 1
  const mrr = questions.length
    ? questions.reduce((total, question) => total + (question.rank ? 1 / question.rank : 0), 0) /
      questions.length
    : 1
  const citations = questions.filter((question) => question.cited !== undefined)
  const cited = citations.filter((question) => question.cited).length
  const minimumRecall = dataset.minimumRecall ?? 1
  return {
    schemaVersion: 1 as const,
    status:
      recall >= minimumRecall && cited === citations.length ? ("pass" as const) : ("fail" as const),
    k,
    minimumRecall,
    recall: Number(recall.toFixed(4)),
    mrr: Number(mrr.toFixed(4)),
    citations: { checked: citations.length, correct: cited },
    questions,
  }
}

export interface EvaluationAnswers {
  producer: string
  version: string
  answers: Record<string, { text: string; citations: string[] }>
}

/** Evaluate explicit answer assertions independently of the retrieval score. No network or model execution. */
export function evaluateAnswers(dataset: RetrievalDataset, submission?: EvaluationAnswers) {
  const results = dataset.questions.flatMap((question) => {
    const expected = question.expect.answer
    if (!expected) return []
    const answer =
      submission && Object.hasOwn(submission.answers, question.id)
        ? submission.answers[question.id]
        : undefined
    const missingText = expected.contains.filter((text) => !answer?.text.includes(text))
    const missingCitations = (expected.citations ?? []).filter(
      (citation) => !answer?.citations.includes(citation),
    )
    return [
      {
        id: question.id,
        passed: !!answer && !missingText.length && !missingCitations.length,
        missingText,
        missingCitations,
      },
    ]
  })
  return {
    method: "literal-assertions",
    ...(submission && { producer: submission.producer, version: submission.version }),
    checked: results.length,
    passed: results.filter((row) => row.passed).length,
    results,
  }
}
