import type { HostOperation } from "./operations-contracts.js"
import { defineOperation, type JsonSchema } from "@docs-sdk-dev/core"
import type {
  publicationHistory,
  rollbackPublication,
} from "@docs-sdk-dev/node/internal/publication"
import { verifySite } from "@docs-sdk-dev/node/internal/artifacts"

import { text, sha256, paths, diffRows, entityChange, offset } from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"

const diffInputs = { against: text, baselinePin: sha256, currentPin: sha256 }

const diffReceipt: JsonSchema = {
  type: "object",
  required: ["buildRevision", "inventoryRevision"],
  properties: { buildRevision: text, inventoryRevision: sha256 },
}

const artifactChanges: JsonSchema = {
  type: "object",
  required: ["added", "modified", "removed"],
  properties: { added: paths, modified: paths, removed: paths },
}

const diffSection: JsonSchema = {
  enum: Object.keys(diffRows),
  description: "Select one kind of publication change.",
}

const publicationDiffOutput: JsonSchema = {
  type: "object",
  required: ["baseline", "current", "artifacts", "routes", "semantic"],
  properties: {
    baseline: diffReceipt,
    current: diffReceipt,
    artifacts: artifactChanges,
    routes: {
      type: "object",
      required: ["pages", "redirects"],
      properties: {
        pages: { type: "array", items: diffRows.pages },
        redirects: { type: "array", items: diffRows.redirects },
      },
    },
    semantic: {
      type: "object",
      required: ["documents", "dependants", "entities", "relations", "evidence", "navigation"],
      properties: {
        documents: { type: "array", items: diffRows.documents },
        dependants: { type: "array", items: diffRows.dependants },
        entities: {
          type: "object",
          additionalProperties: {
            type: "array",
            items: {
              type: "object",
              required: ["variant", "change", "causes"],
              properties: entityChange,
            },
          },
        },
        relations: { type: "array", items: diffRows.relations },
        evidence: { type: "array", items: diffRows.evidence },
        externalReferences: { type: "array", items: diffRows.externalReferences },
        navigation: { type: "boolean" },
      },
    },
  },
}

export const publicationManagementOperations: readonly HostOperation[] = [
  defineOperation({
    id: "docs.diff",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Compare two verified publications by artifact bytes, routes, redirects, semantic facts, evidence and transitive consumers.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["against"],
      additionalProperties: false,
      properties: diffInputs,
    },
    output: publicationDiffOutput,
    run: async (
      input: Parameters<typeof import("./publication-diff.js").diffPublications>[1],
      { root }: Host,
    ) => (await import("./publication-diff.js")).diffPublications(root, input),
  }),
  defineOperation({
    id: "docs.diff.page",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Read one page of publication changes. A continuation pins both verified inventories and the selected section.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["against", "section"],
      additionalProperties: false,
      properties: {
        ...diffInputs,
        section: diffSection,
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Rows per page. Default 25.",
        },
        cursor: text,
      },
    },
    output: {
      type: "object",
      required: ["baseline", "current", "section", "total", "items"],
      properties: {
        baseline: diffReceipt,
        current: diffReceipt,
        section: diffSection,
        total: offset,
        items: { type: "array" },
        navigation: { type: "boolean" },
        nextCursor: text,
      },
      oneOf: Object.entries(diffRows).map(([section, items]) => ({
        properties: { section: { enum: [section] }, items: { type: "array", items } },
      })),
    },
    run: async (
      input: Parameters<typeof import("./publication-diff.js").diffPublicationPage>[1],
      { root }: Host,
    ) => (await import("./publication-diff.js")).diffPublicationPage(root, input),
  }),
  defineOperation({
    id: "docs.history",
    version: 1,
    reads: ["output", "host-state"],
    projectCode: "none",
    summary:
      "List locally recorded static publications, the active revision and any recorded lock owner. For a bounded page, supply limit and continue with nextOffset and expectedHistoryRevision.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      properties: {
        offset,
        limit: { type: "integer", minimum: 1, maximum: 100 },
        expectedHistoryRevision: sha256,
      },
    },
    output: {
      type: "object",
      required: ["active", "revisions"],
      properties: {
        active: { type: ["string", "null"] },
        revisions: { type: "array", items: text },
        historyRevision: sha256,
        total: offset,
        nextOffset: { type: "integer", minimum: 1 },
        writer: {
          type: ["object", "null"],
          required: ["host", "pid"],
          properties: { host: text, pid: { type: "integer", minimum: 1 } },
          description:
            "Recorded lock owner. Null means the owner is unknown. Omitted when no lock was observed.",
        },
      },
    },
    async run(input: NonNullable<Parameters<typeof publicationHistory>[1]>, { root }: Host) {
      const { publicationHistory } = await import("@docs-sdk-dev/node/internal/publication")
      return publicationHistory(root, input)
    },
  }),
  defineOperation({
    id: "docs.rollback",
    version: 1,
    reads: ["output", "host-state"],
    projectCode: "none",
    summary: "Verify and activate a stored static publication with an expected-current revision.",
    effect: "write",
    changes: ["output", "host-state"],
    idempotent: true,
    input: {
      type: "object",
      required: ["revision", "expectedCurrent"],
      additionalProperties: false,
      properties: {
        revision: { type: "string", pattern: "^[0-9a-f]{64}$" },
        expectedCurrent: { type: "string", pattern: "^[0-9a-f]{64}$" },
      },
    },
    output: {
      type: "object",
      required: ["buildRevision", "inventoryRevision", "alreadyCurrent"],
      properties: {
        buildRevision: sha256,
        inventoryRevision: sha256,
        alreadyCurrent: { type: "boolean" },
      },
    },
    async run(input: Parameters<typeof rollbackPublication>[1], { root }: Host) {
      const { rollbackPublication } = await import("@docs-sdk-dev/node/internal/publication")
      return rollbackPublication(root, input)
    },
  }),
  defineOperation({
    id: "docs.verify",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Verify every published artifact byte, optionally pin the inventory digest or compare a verified build directory.",
    input: {
      type: "object",
      additionalProperties: false,
      properties: { expectedRevision: sha256, against: text },
    },
    output: {
      type: "object",
      required: ["buildRevision", "inventoryRevision", "files"],
      properties: {
        ...diffReceipt.properties,
        files: offset,
        against: sha256,
        changes: artifactChanges,
      },
    },
    run: (input: Parameters<typeof verifySite>[1], { root }: Host) => verifySite(root, input),
  }),
]
