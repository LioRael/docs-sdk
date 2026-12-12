import {
  defineOperation,
  DocsError,
  type JsonSchema,
  type RetrievalDataset,
} from "@docs-sdk-dev/core"
import {
  createDocumentationInsights,
  insightMetrics,
  type InsightSnapshot,
  type InsightEvidence,
} from "@docs-sdk-dev/core/insights"
import type { Host, HostOperation } from "./operations-contracts.js"
import { searchIndex } from "./operations-publication-reader.js"
import { datasetSchema, evaluatePublishedRetrieval } from "./operations-retrieval.js"
import { paths, sha256, text } from "./operations-schemas.js"

const counts: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["metric", "count"],
    additionalProperties: false,
    properties: {
      metric: { enum: insightMetrics },
      target: text,
      count: { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
    },
  },
}
const snapshot: JsonSchema = {
  type: "object",
  required: ["schemaVersion", "buildRevision", "counts"],
  additionalProperties: false,
  properties: { schemaVersion: { enum: [1] }, buildRevision: text, counts },
}

interface InsightRequest {
  snapshot: InsightSnapshot
  dataset?: RetrievalDataset
  apis?: string[]
  coverage?: InsightEvidence["coverage"]
  expectedInventoryRevision?: string
}

export const insightOperations: readonly HostOperation[] = [
  defineOperation({
    id: "docs.insights",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Review public aggregate counters against the current publication and rerun reviewed retrieval questions. Returns maintenance tasks and a regression dataset.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["snapshot"],
      additionalProperties: false,
      properties: {
        snapshot,
        dataset: datasetSchema,
        apis: paths,
        coverage: {
          type: "array",
          items: {
            type: "object",
            required: ["subject", "expected", "status"],
            additionalProperties: false,
            properties: { subject: text, expected: { type: "boolean" }, status: text },
          },
        },
        expectedInventoryRevision: sha256,
      },
    },
    output: {
      type: "object",
      required: ["schemaVersion", "buildRevision", "indexRevision", "counts", "tasks", "dataset"],
      additionalProperties: false,
      properties: {
        ...snapshot.properties,
        indexRevision: sha256,
        inventoryRevision: sha256,
        dataset: datasetSchema,
        tasks: {
          type: "array",
          items: {
            type: "object",
            required: ["action", "reason", "count"],
            additionalProperties: false,
            properties: {
              action: text,
              reason: text,
              count: { type: "integer", minimum: 1 },
              target: text,
            },
          },
        },
      },
    },
    async run(
      { snapshot, dataset, apis, coverage, expectedInventoryRevision }: InsightRequest,
      host: Host,
    ) {
      const index = await searchIndex(host, snapshot.buildRevision, expectedInventoryRevision)
      const evaluation = dataset && evaluatePublishedRetrieval(dataset, index)
      try {
        const insights = createDocumentationInsights(index.manifest, {
          questions: dataset?.questions,
          apis,
        })
        insights.merge(snapshot)
        const report = insights.report({ evaluation, coverage })
        return { ...report, ...index.receipt, dataset: { ...dataset, ...report.dataset } }
      } catch {
        throw new DocsError(
          "DOCS_OPERATION_INPUT",
          "Use unique question IDs and positive, safe counts for approved targets in this public build.",
        )
      }
    },
  }),
]
