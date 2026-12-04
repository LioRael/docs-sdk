import type { HostOperation } from "./operations-contracts.js"
import { projectReadingChoices } from "@docs-sdk-dev/reader"
import { retrievalHit } from "@docs-sdk-dev/reader/retrieval"
import { contextualSearch, readingContext } from "@docs-sdk-dev/reader"
import { readFile, realpath } from "node:fs/promises"
import { isAbsolute, relative, resolve, sep } from "node:path"
import {
  canonicalJson,
  defineOperation,
  DocsError,
  validateSchema,
  type Context,
  type JsonSchema,
} from "@docs-sdk-dev/core"
import { createReader } from "@docs-sdk-dev/reader"
import {
  evaluateRetrieval,
  evaluateAnswers,
  type EvaluationAnswers,
  type RetrievalDataset,
} from "@docs-sdk-dev/core"
import { digest } from "@docs-sdk-dev/node/internal/project"

import { sha256, text, context, paths, buildRevisionPin, offset } from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"
import { searchIndex } from "./operations-publication-reader.js"

const searchInventoryPin = {
  ...sha256,
  description:
    "Verify the published manifest and search index against this retained artifact inventory SHA-256.",
}

const searchResults: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: [
      "section",
      "document",
      "route",
      "title",
      "context",
      "sources",
      "snippet",
      "score",
      "rank",
      "citation",
    ],
    properties: {
      section: text,
      document: text,
      route: text,
      title: { type: "string" },
      heading: { type: "string" },
      subheading: { type: "string" },
      context,
      sources: paths,
      snippet: { type: "string" },
      score: { type: "number" },
      rank: { type: "integer", minimum: 1 },
      citation: {
        type: "object",
        required: ["revision", "document", "section", "route", "context", "sources"],
        properties: {
          revision: text,
          inventoryRevision: sha256,
          document: text,
          section: text,
          route: text,
          context,
          sources: paths,
        },
      },
    },
  },
}

const retrievalQuestions: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["id", "rank", "hit", "top"],
    properties: {
      id: text,
      rank: { type: ["integer", "null"], minimum: 1 },
      hit: { type: "boolean" },
      cited: { type: "boolean" },
      top: paths,
    },
    oneOf: [
      { properties: { hit: { enum: [true] }, rank: { type: "integer" } } },
      { properties: { hit: { enum: [false] }, rank: { type: "null" }, cited: { enum: [false] } } },
    ],
  },
}

const datasetSchema: JsonSchema = {
  type: "object",
  required: ["schemaVersion", "questions"],
  additionalProperties: false,
  properties: {
    schemaVersion: { enum: [1] },
    k: { type: "integer", minimum: 1 },
    minimumRecall: { type: "number", minimum: 0, maximum: 1 },
    questions: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "question", "expect"],
        additionalProperties: false,
        properties: {
          id: text,
          question: text,
          context,
          expect: {
            type: "object",
            required: ["section"],
            additionalProperties: false,
            properties: {
              section: { type: ["string", "array"], items: text },
              source: text,
              answer: {
                type: "object",
                additionalProperties: false,
                required: ["contains"],
                properties: { contains: { type: "array", items: text }, citations: paths },
              },
            },
          },
        },
      },
    },
  },
}

const answersSchema: JsonSchema = {
  type: "object",
  required: ["producer", "version", "answers"],
  additionalProperties: false,
  properties: {
    producer: text,
    version: text,
    answers: {
      type: "object",
      additionalProperties: {
        type: "object",
        required: ["text", "citations"],
        additionalProperties: false,
        properties: { text, citations: paths },
      },
    },
  },
}

export const retrievalOperations: readonly HostOperation[] = [
  defineOperation({
    id: "docs.search",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Find the sections that answer a question, ranked by BM25, in the editions the context allows. Use it when you do not know an entity ID; results include section and document IDs for docs_read and semantic_trace.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["query"],
      additionalProperties: false,
      properties: {
        query: {
          ...text,
          description: "Words to look for, in any language the documentation uses.",
        },
        context: {
          ...context,
          description: 'Edition, such as { "locale": "fr" }. Pages without editions always match.',
        },
        limit: { type: "integer", description: "Results per page, 1 to 20. Default 5." },
        cursor: {
          ...text,
          description:
            "Continue the same query and context using nextCursor from the previous page.",
        },
        expectedBuildRevision: buildRevisionPin,
        expectedInventoryRevision: searchInventoryPin,
      },
    },
    output: {
      type: "object",
      required: ["query", "terms", "results", "indexRevision", "buildRevision"],
      properties: {
        query: text,
        terms: paths,
        results: searchResults,
        indexRevision: sha256,
        buildRevision: text,
        inventoryRevision: sha256,
        nextCursor: text,
      },
    },
    async run(
      {
        query,
        context,
        limit = 5,
        cursor,
        expectedBuildRevision,
        expectedInventoryRevision,
      }: {
        query: string
        context?: Context
        limit?: number
        cursor?: string
        expectedBuildRevision?: string
        expectedInventoryRevision?: string
      },
      host: Host,
    ) {
      if (limit < 1 || limit > 20)
        throw new DocsError("DOCS_OPERATION_INPUT", "limit must be from 1 to 20.", {
          field: "input.limit",
        })
      const { search, receipt, manifest, readText } = await searchIndex(
        host,
        expectedBuildRevision,
        expectedInventoryRevision,
      )
      context = readingContext(projectReadingChoices(manifest.dimensionDeclarations), context)
      const scope = digest(
        canonicalJson([
          receipt.buildRevision,
          receipt.indexRevision,
          query,
          context ?? {},
          ...(receipt.inventoryRevision === undefined ? [] : [receipt.inventoryRevision]),
        ]),
      )
      const invalid = () =>
        new DocsError("DOCS_SEARCH_CURSOR", "Invalid or stale search cursor. Restart the query.", {
          field: "input.cursor",
        })
      let offset = 0
      if (cursor !== undefined) {
        const match = /^([0-9a-f]{64}):([1-9][0-9]{0,14})$/.exec(cursor)
        if (!match || match[1] !== scope) throw invalid()
        offset = Number(match[2])
      }
      const filters =
        manifest.dimensionDeclarations?.length &&
        (Object.keys(context).length ||
          manifest.documents.some((page) => page.availability || page.contextVariants?.length))
          ? contextualSearch(manifest, createReader(manifest, readText), context).options
          : { context }
      const found = search.query(query, { ...filters, offset, limit: limit + 1 })
      if (offset && !found.results.length) throw invalid()
      return {
        ...found,
        results: found.results.slice(0, limit).map((result, position) => {
          const { rank, citation } = retrievalHit(
            result,
            receipt.buildRevision,
            offset + position + 1,
            receipt.inventoryRevision,
          )
          return { ...result, rank, citation }
        }),
        ...receipt,
        ...(found.results.length > limit && { nextCursor: scope + ":" + (offset + limit) }),
      }
    },
  }),
  defineOperation({
    id: "docs.eval",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "none",
    summary:
      "Run the retrieval evaluation: does search find the expected section, in the asked edition, citing the expected source?",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      properties: {
        run: {
          type: "string",
          pattern: "^isolated-[a-zA-Z0-9]{6}$",
          description: "Read the publication produced by docs build --isolated.",
        },
        threshold: { type: "number", minimum: 0, maximum: 1 },
        answers: text,
        suggestions: { type: "boolean" },
        dataset: {
          ...text,
          description: "Project-relative dataset path. Default content/evals/retrieval.json.",
        },
        expectedDatasetRevision: { ...sha256, description: "Require these exact dataset bytes." },
        expectedIndexRevision: { ...sha256, description: "Require this published search index." },
        expectedInventoryRevision: searchInventoryPin,
      },
    },
    output: {
      type: "object",
      required: [
        "schemaVersion",
        "status",
        "k",
        "minimumRecall",
        "recall",
        "mrr",
        "citations",
        "questions",
        "dataset",
        "datasetRevision",
        "indexRevision",
        "buildRevision",
      ],
      properties: {
        schemaVersion: { enum: [1] },
        status: { enum: ["pass", "fail"] },
        k: { type: "integer" },
        minimumRecall: { type: "number" },
        recall: { type: "number", minimum: 0, maximum: 1 },
        mrr: { type: "number", minimum: 0, maximum: 1 },
        citations: {
          type: "object",
          required: ["checked", "correct"],
          properties: { checked: offset, correct: offset },
        },
        answersRevision: sha256,
        answers: { type: "object", required: ["checked", "passed"] },
        gaps: {
          type: "array",
          items: { type: "object", required: ["id", "question", "suggestion"] },
        },
        questions: retrievalQuestions,
        dataset: text,
        datasetRevision: sha256,
        indexRevision: sha256,
        buildRevision: text,
        inventoryRevision: sha256,
      },
    },
    async run(
      {
        run,
        threshold,
        answers,
        suggestions,
        dataset = "content/evals/retrieval.json",
        expectedDatasetRevision,
        expectedIndexRevision,
        expectedInventoryRevision,
      }: {
        run?: string
        threshold?: number
        answers?: string
        suggestions?: boolean
        dataset?: string
        expectedDatasetRevision?: string
        expectedIndexRevision?: string
        expectedInventoryRevision?: string
      },
      { root }: Host,
    ) {
      const path = resolve(root, dataset)
      const local = relative(resolve(root), path)
      if (!local || local.startsWith("..") || isAbsolute(local))
        throw new DocsError("DOCS_OPERATION_INPUT", "The dataset must be inside the project.", {
          field: "input.dataset",
        })
      const projectRoot = await realpath(root)
      const actual = await realpath(path).catch(() => {
        throw new DocsError("DOCS_SOURCE_MISSING", "No retrieval dataset.", { source: dataset })
      })
      const resolved = relative(projectRoot, actual)
      if (!resolved || resolved === ".." || resolved.startsWith(".." + sep) || isAbsolute(resolved))
        throw new DocsError("DOCS_OPERATION_INPUT", "The dataset must be inside the project.", {
          field: "input.dataset",
        })
      const bytes = await readFile(actual)
      const datasetRevision = digest(bytes)
      if (expectedDatasetRevision && expectedDatasetRevision !== datasetRevision)
        throw new DocsError(
          "DOCS_EVAL_REVISION",
          "The retrieval dataset differs from the expected revision.",
          { source: dataset },
        )
      const parsed: unknown = JSON.parse(bytes.toString("utf8"))
      const issues = validateSchema(datasetSchema, parsed, "dataset")
      if (issues.length)
        throw new DocsError("DOCS_EVAL_INVALID", `${issues[0]!.path}: ${issues[0]!.message}`, {
          source: dataset,
        })
      const runRoot = run ? resolve(projectRoot, ".docs-sdk", run) : projectRoot
      if (run && (await realpath(runRoot)) !== runRoot)
        throw new DocsError("DOCS_RUN_DIRECTORY", "Expected a local private build directory.")
      const {
        search,
        receipt,
        manifest,
        readText,
        path: indexPath,
      } = await searchIndex({ root: runRoot }, undefined, expectedInventoryRevision)
      if (expectedIndexRevision && expectedIndexRevision !== receipt.indexRevision)
        throw new DocsError(
          "DOCS_EVAL_REVISION",
          "The search index differs from the expected revision.",
          { source: indexPath },
        )
      const tasks = parsed as RetrievalDataset
      if (
        tasks.questions.some(
          (q) =>
            q.expect.answer &&
            !q.expect.answer.contains.length &&
            !q.expect.answer.citations?.length,
        )
      )
        throw new DocsError(
          "DOCS_EVAL_INVALID",
          "Each answer needs at least one text or citation assertion.",
          { source: dataset },
        )
      const reader = manifest.dimensionDeclarations?.length
        ? createReader(manifest, readText)
        : undefined
      const retrieval = evaluateRetrieval(
        threshold === undefined ? tasks : { ...tasks, minimumRecall: threshold },
        reader
          ? {
              query(query, options) {
                const requested = readingContext(
                  projectReadingChoices(manifest.dimensionDeclarations),
                  options?.context,
                )
                return search.query(query, {
                  ...contextualSearch(manifest, reader, requested).options,
                  limit: options?.limit,
                })
              },
            }
          : search,
      )
      let submission: EvaluationAnswers | undefined
      let answersRevision: string | undefined
      if (answers) {
        const path = await realpath(resolve(projectRoot, answers))
        const local = relative(projectRoot, path)
        if (!local || local === ".." || local.startsWith(".." + sep) || isAbsolute(local))
          throw new DocsError("DOCS_OPERATION_INPUT", "The answers must be inside the project.", {
            field: "input.answers",
          })
        const bytes = await readFile(path)
        answersRevision = digest(bytes)
        const input = JSON.parse(bytes.toString("utf8"))
        const errors = validateSchema(answersSchema, input, "answers")
        if (errors.length)
          throw new DocsError("DOCS_EVAL_INVALID", errors[0]!.message, { source: answers })
        submission = input
      }
      const judged = evaluateAnswers(tasks, submission)
      const gaps = retrieval.questions.flatMap((row, index) =>
        !row.hit || row.cited === false
          ? [
              {
                id: row.id,
                question: tasks.questions[index]!.question,
                expected: tasks.questions[index]!.expect,
                retrieved: row.top,
                suggestion: !row.hit
                  ? "Check the expected section for the reader's terminology, then rebuild and rerun the same dataset."
                  : "Check provenance for the expected section and update the authoritative source.",
              },
            ]
          : [],
      )
      return {
        dataset,
        datasetRevision,
        ...receipt,
        ...retrieval,
        ...(suggestions && { gaps }),
        ...(judged.checked || submission
          ? { answers: judged, ...(answersRevision && { answersRevision }) }
          : {}),
        status: retrieval.status === "pass" && judged.checked === judged.passed ? "pass" : "fail",
      }
    },
  }),
]
