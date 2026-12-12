import {
  documentEntityId,
  resolveContext,
  sectionEntityId,
  variantId,
  type Manifest,
  type Context,
} from "@docs-sdk-dev/reader"
import type { DocumentationEventSink, DocumentationEventSubject } from "./events.js"
import type { DerivationRow } from "./content-derivation.js"
import type { RetrievalDataset, RetrievalQuestion, evaluateRetrieval } from "./search.js"

const scopes = {
  "search.query": "total",
  "search.miss": "total",
  "agent.retrieved": "total",
  "agent.failed": "total",
  "agent.question": "question",
  "guide.step-failed": "section",
  "agent.succeeded": "total",
  "document.read": "document",
  "agent.read": "document",
  "feedback.submitted": "document",
  "feedback.helpful": "document",
  "feedback.unhelpful": "document",
  "example.run": "document",
  "example.failed": "document",
  "question.miss": "question",
  "api.used": "api",
} as const

/** No query text, account IDs, answers, arbitrary dimensions or timestamps. */
export type InsightMetric = keyof typeof scopes
export const insightMetrics = Object.freeze(Object.keys(scopes) as InsightMetric[])

interface Counter {
  metric: InsightMetric
  target?: string
  count: number
}

/** Aggregate counters for exactly one public publication. */
export interface InsightSnapshot {
  schemaVersion: 1
  buildRevision: string
  counts: Counter[]
}

export interface InsightCatalog {
  /** Public regression questions written and reviewed by a maintainer. */
  questions?: readonly RetrievalQuestion[]
  /** Public API entity IDs from the host's independent inventory. */
  apis?: readonly string[]
}

export interface InsightEvidence {
  /** Pass the question outcomes from evaluateRetrieval or docs eval. */
  evaluation?: Pick<ReturnType<typeof evaluateRetrieval>, "questions"> & { buildRevision?: string }
  /** Pass the public results of auditReferenceCoverage for the same publication. */
  coverage?: readonly { subject: string; expected: boolean; status: string }[]
  /** Only stale targets that are in the public manifest can produce tasks. */
  derivations?: readonly Pick<DerivationRow, "status" | "target">[]
}

export interface InsightTask {
  action:
    | "review-document"
    | "reproduce-example"
    | "reproduce-step"
    | "review-search"
    | "repair-retrieval"
    | "review-agent-task"
    | "document-api"
    | "review-edition"
  target?: string
  reason: InsightMetric | "retrieval-miss" | "incorrect-citation" | "stale-edition"
  count: number
}

const followUp: Partial<Record<InsightMetric, InsightTask["action"]>> = {
  "question.miss": "review-search",
  "search.miss": "review-search",
  "example.failed": "reproduce-example",
  "guide.step-failed": "reproduce-step",
  "feedback.unhelpful": "review-document",
  "agent.failed": "review-agent-task",
}

export interface InsightReport extends InsightSnapshot {
  tasks: InsightTask[]
  /** Reviewed cases for docs eval. Expectations are never copied from ranked hits. */
  dataset: RetrievalDataset
}

type Delivery = { visibility: "public" | "protected"; signal?: AbortSignal }

/**
 * Opt-in, in-memory counters. Supply a public manifest, never a per-session view.
 * A host decides when to subscribe, persist a batch, and discard the counters.
 */
export function createDocumentationInsights(
  manifest: Pick<Manifest, "documents" | "buildRevision">,
  catalog: InsightCatalog = {},
) {
  const revision = manifest.buildRevision
  const documents = new Set<string>()
  const keys = new Map<string, string>()
  const steps = new Map<string, Map<string, string>>()
  const sections = new Set<string>()
  const editions = new Map<string, { context: Context; id: string }[]>()
  for (const page of manifest.documents) {
    const entity = documentEntityId(page.identity)
    const context = page.identity.dimensions
    const id = variantId(entity, context)
    documents.add(id)
    keys.set(page.key, id)
    const pageSteps = new Map<string, string>()
    for (const section of page.sections) {
      const step = variantId(sectionEntityId(page.identity, section.id), context)
      pageSteps.set(section.id, step)
      sections.add(step)
    }
    steps.set(id, pageSteps)
    const variants = editions.get(entity) ?? []
    variants.push({ context, id })
    editions.set(entity, variants)
  }
  const questions = new Map((catalog.questions ?? []).map((q) => [q.id, structuredClone(q)]))
  if (questions.size !== (catalog.questions?.length ?? 0))
    throw new Error("Expected a unique ID for each reviewed question.")
  const apis = new Set(catalog.apis)
  const counters = new Map<string, Counter>()
  const targets = { api: apis, question: questions, document: documents, section: sections }

  function document(subject?: DocumentationEventSubject) {
    if (!subject || subject.revision !== revision) return
    const key = keys.get(subject.document)
    if (key) return key
    const variants = editions.get(subject.document)
    if (!variants) return documents.has(subject.document) ? subject.document : undefined
    const match = resolveContext(variants, subject.context ?? {})
    if (match.status === "exact") return match.value.id
  }

  function add(metric: InsightMetric, target?: string, count = 1, into = counters) {
    const key = JSON.stringify([metric, target])
    const total = (into.get(key)?.count ?? 0) + count
    if (!Number.isSafeInteger(total)) throw new Error("Insight counter overflow.")
    into.set(key, { metric, ...(target !== undefined && { target }), count: total })
  }

  const observe: DocumentationEventSink = (event, signal) => {
    // Build observers can receive host-only data. Never copy it into a public report.
    if (signal.aborted || event.phase === "build") return
    switch (event.name) {
      case "search.query":
      case "search.miss":
        return add(event.name)
      case "agent.retrieved":
        if (event.data.revision === revision) add(event.name)
        return
      case "agent.task-feedback":
        return add(event.data.outcome === "failed" ? "agent.failed" : "agent.succeeded")
      case "document.read":
      case "agent.read":
      case "feedback.submitted":
      case "example.run":
      case "example.failed": {
        const target = document(event.data.subject)
        if (target) add(event.name, target)
      }
    }
  }

  function snapshot(): InsightSnapshot {
    return {
      schemaVersion: 1,
      buildRevision: revision,
      counts: [...counters.keys()].sort().map((key) => ({ ...counters.get(key)! })),
    }
  }

  /** Revalidate host-supplied targets. Reject an invalid batch before updating any counters. */
  function merge(batch: InsightSnapshot) {
    if (batch.schemaVersion !== 1 || batch.buildRevision !== revision)
      throw new Error("Insight batch belongs to a different release or schema.")
    const pending = new Map(counters)
    for (const { metric, count, target } of batch.counts) {
      const scope = typeof metric === "string" && Object.hasOwn(scopes, metric) && scopes[metric]
      if (
        !Number.isSafeInteger(count) ||
        count <= 0 ||
        !(scope === "total"
          ? target === undefined
          : typeof target === "string" && scope && targets[scope].has(target))
      )
        throw new Error("Expected a positive count and an approved public target.")
      add(metric, target, count, pending)
    }
    for (const [key, counter] of pending) counters.set(key, counter)
  }

  function report(evidence: InsightEvidence = {}): InsightReport {
    const batch = snapshot()
    const tasks: InsightTask[] = []
    const cases = new Set<string>()
    const missing = new Set(
      evidence.coverage
        ?.filter((row) => row.expected && row.status === "missing")
        .map((row) => row.subject),
    )
    for (const { metric, target, count } of batch.counts) {
      if (metric === "question.miss" && target) cases.add(target)
      const action =
        metric === "api.used" && target && missing.has(target) ? "document-api" : followUp[metric]
      if (action) tasks.push({ action, reason: metric, count, ...(target && { target }) })
    }
    const evaluation = evidence.evaluation
    if (evaluation?.buildRevision !== undefined && evaluation.buildRevision !== revision)
      throw new Error("Retrieval results belong to a different release.")
    for (const row of evaluation?.questions ?? []) {
      if (!questions.has(row.id) || (row.hit && row.cited !== false)) continue
      cases.add(row.id)
      tasks.push({
        action: "repair-retrieval",
        target: row.id,
        reason: row.hit ? "incorrect-citation" : "retrieval-miss",
        count: 1,
      })
    }
    const stale = new Set(
      evidence.derivations
        ?.filter((row) => row.status === "stale")
        .map((row) => row.target.variantId),
    )
    for (const target of stale)
      if (documents.has(target))
        tasks.push({ action: "review-edition", target, reason: "stale-edition", count: 1 })
    return {
      ...batch,
      tasks: tasks.sort((a, b) => b.count - a.count),
      dataset: {
        schemaVersion: 1,
        questions: [...cases].sort().map((id) => structuredClone(questions.get(id)!)),
      },
    }
  }

  return {
    /** Subscribe to a public client or server event channel. */
    observe,
    /** Call only after a successful host submission. Submitted events alone carry no vote. */
    feedback(subject: DocumentationEventSubject, helpful: boolean, delivery: Delivery) {
      if (
        delivery.visibility !== "public" ||
        delivery.signal?.aborted ||
        typeof helpful !== "boolean"
      )
        return
      const target = document(subject)
      if (target) add(helpful ? "feedback.helpful" : "feedback.unhelpful", target)
    },
    /** Attribute a miss to a preapproved question ID without capturing what the reader typed. */
    miss(id: string, delivery: Delivery) {
      if (delivery.visibility === "public" && !delivery.signal?.aborted && questions.has(id))
        add("question.miss", id)
    },
    /** Record a request for an approved task. No agent prompt or query is retained. */
    agentQuestion(id: string, delivery: Delivery) {
      if (delivery.visibility === "public" && !delivery.signal?.aborted && questions.has(id))
        add("agent.question", id)
    },
    /** Group failed checks by an existing public guide section. */
    stepFailed(subject: DocumentationEventSubject, delivery: Delivery) {
      if (delivery.visibility !== "public" || delivery.signal?.aborted || !subject.section) return
      const id = document(subject)
      const step = id && steps.get(id)?.get(subject.section)
      if (step) add("guide.step-failed", step)
    },
    apiUsed(id: string, delivery: Delivery) {
      if (delivery.visibility === "public" && !delivery.signal?.aborted && apis.has(id))
        add("api.used", id)
    },
    snapshot,
    /** Drain once per delivery window. On failure merge the batch back before retrying. */
    drain() {
      const batch = snapshot()
      counters.clear()
      return batch
    },
    merge,
    report,
  }
}
