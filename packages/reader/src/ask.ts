import type { openDocs } from "./open-docs.js"
import { doc } from "./references.js"
import type { RetrievalCitation } from "./retrieval.js"
import type { Context } from "./semantic.js"

/** A section the answer may draw on, in ranked order. */
export interface AskSource {
  title: string
  heading?: string
  /** The site path of the section, such as `/guide/install/#requirements`. */
  route: string
  markdown: string
  citation?: RetrievalCitation
}

export interface AskInput {
  question: string
  /** The reader's context, such as `{ locale: "fr" }`. */
  context: Context
  sources: AskSource[]
  /** Aborted when the reader leaves or cancels. Pass it to the model request. */
  signal: AbortSignal
}

export interface AskHandlerOptions {
  /** An opened publication, from `openDocs`. Answers read only its public sections. */
  docs: Awaited<ReturnType<typeof openDocs>>
  /** Write an answer from the question and its sources with the model of your choice. */
  answer(input: AskInput): string | Promise<string>
  /** How many sections to pass to `answer`. Defaults to 5. */
  limit?: number
  /** The longest question accepted, in characters. Defaults to 500. */
  maxQuestionLength?: number
}

/** What the handler returns for a question: the answer and the sections it was given. */
export interface AskResponse {
  answer: string
  sources: Omit<AskSource, "markdown">[]
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  })

function readContext(value: unknown): Context | undefined {
  if (value === undefined) return {}
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined
  const entries = Object.entries(value)
  if (entries.length > 8) return undefined
  for (const [name, dimension] of entries)
    if (
      !/^[A-Za-z][A-Za-z0-9-]{0,31}$/.test(name) ||
      typeof dimension !== "string" ||
      dimension.length > 64
    )
      return undefined
  return Object.fromEntries(entries) as Context
}

/**
 * A fetch-style handler for the Ask AI plugin. It accepts `POST { question, context? }`, finds the best-matching
 * sections with the publication's search index, reads their Markdown, and returns `{ answer, sources }`. The model
 * call is yours: Docs SDK does not choose a provider or hold a key. Mount it at the `endpoint` given to `askAiTheme`.
 */
export function createAskHandler(options: AskHandlerOptions) {
  const limit = options.limit ?? 5
  const maxLength = options.maxQuestionLength ?? 500
  return async function handle(request: Request): Promise<Response> {
    if (request.method !== "POST")
      return new Response(null, { status: 405, headers: { allow: "POST" } })
    let body: { question?: unknown; context?: unknown }
    try {
      body = (await request.json()) as typeof body
    } catch {
      return json(400, {
        error: 'Send a JSON body such as { "question": "How do I install it?" }.',
      })
    }
    const question = typeof body?.question === "string" ? body.question.trim() : ""
    if (!question || question.length > maxLength)
      return json(400, { error: `Ask a question of 1 to ${maxLength} characters.` })
    const context = readContext(body.context)
    if (!context) return json(400, { error: "The context must map dimension names to strings." })
    const docs = options.docs.withContext(context)
    const sources: AskSource[] = []
    let answer: string
    try {
      const { hits } = await docs.retrieve(question, { limit, signal: request.signal })
      for (const { result, citation } of hits) {
        request.signal.throwIfAborted()
        const path = result.document.split("@")[0]!.replace(/^document:/, "")
        const section = result.section.split("@")[0]!.split("#")[1]
        const heading = result.subheading ? result.route.split("#")[1] : undefined
        const read = await docs.reader
          .read({ ...doc(path), dimensions: result.context }, section, heading)
          .catch(() => undefined)
        if (!read) continue
        sources.push({
          title: result.title,
          ...(result.heading && { heading: result.heading }),
          route: result.route,
          markdown: read.markdown,
          citation,
        })
      }
      request.signal.throwIfAborted()
      answer = await options.answer({ question, context, sources, signal: request.signal })
    } catch (error) {
      if (request.signal.aborted) return new Response(null, { status: 499 })
      console.error("Docs SDK Ask AI answer failed:", error)
      return json(502, { error: "The answer could not be written. Try again later." })
    }
    const response: AskResponse = {
      answer,
      sources: sources.map(({ markdown: _markdown, ...source }) => source),
    }
    return json(200, response)
  }
}
