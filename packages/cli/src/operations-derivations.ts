import type { HostOperation } from "./operations-contracts.js"
import { defineOperation, type JsonSchema } from "@docs-sdk-dev/core"
import type { planDerivationConfirmation, reportDerivations } from "@docs-sdk-dev/node"
import type { derivationsPage } from "./derivations.js"

import { snapshotPinInput, text, context, sha256, offset } from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"

const derivationSelection = {
  ...snapshotPinInput,
  properties: {
    ...snapshotPinInput.properties,
    document: {
      type: ["string", "array"],
      items: text,
      description: "One or more target document identities or variant IDs.",
    },
    scope: { ...text, description: "Target scope and its nested scopes." },
    dimension: { ...text, description: "Target context dimension." },
    context,
    source: { ...text, description: "Source entity identity or variant ID." },
  },
} satisfies JsonSchema

const derivationStatus = { enum: ["missing", "untracked", "stale", "current", "unverifiable"] }

const derivationDomain = { enum: ["authored", "content", "fact"] }

const derivationPin = {
  type: "object",
  required: ["variant", "domain", "version", "revision"],
  properties: {
    variant: text,
    domain: derivationDomain,
    version: { enum: [1] },
    revision: text,
    verification: { enum: ["unverifiable"] },
  },
} satisfies JsonSchema

const derivationInput = {
  ...derivationSelection,
  properties: {
    ...derivationSelection.properties,
    status: derivationStatus,
    requireCurrent: {
      type: "boolean",
      description: "Fail if selected derivations need attention.",
    },
  },
} satisfies JsonSchema

const derivationEndpoint = {
  type: "object",
  required: ["document", "variantId", "context", "domain"],
  properties: {
    document: text,
    variantId: text,
    context,
    domain: derivationDomain,
    revision: text,
    route: text,
    file: text,
  },
} satisfies JsonSchema

const derivationRows = {
  type: "array",
  items: {
    type: "object",
    required: ["status", "target", "source"],
    properties: {
      status: derivationStatus,
      dimension: text,
      missing: { enum: ["source", "target"] },
      target: derivationEndpoint,
      source: derivationEndpoint,
      acknowledged: derivationPin,
      overlay: {
        type: "object",
        description:
          "The field overlay that records the review of a generated edition. Pending fields need an overlay entry with from and value.",
        required: ["source", "pending"],
        properties: {
          source: text,
          pending: { type: "array", items: { type: "array", items: text } },
        },
      },
    },
  },
} satisfies JsonSchema

const derivationOutput = {
  type: "object",
  required: ["snapshotRevision", "sourceReview", "rows", "summary", "diagnostics"],
  properties: {
    snapshotRevision: sha256,
    rows: derivationRows,
    sourceReview: text,
    status: { enum: ["pass", "fail"] },
    summary: {
      type: "object",
      required: ["missing", "untracked", "stale", "current", "unverifiable"],
      properties: {
        missing: offset,
        untracked: offset,
        stale: offset,
        current: offset,
        unverifiable: offset,
      },
    },
    diagnostics: {
      type: "array",
      items: {
        type: "object",
        required: ["code", "message"],
        properties: { code: text, message: text, severity: text, entity: text, source: text },
      },
    },
  },
} satisfies JsonSchema

export const derivationsOperations: readonly HostOperation[] = [
  defineOperation({
    id: "docs.derivations",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Report missing, untracked, stale, and current derived editions and their sources. Filter by target context or inspect the editions affected by a source.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: derivationInput,
    output: derivationOutput,
    run: async (input: Parameters<typeof reportDerivations>[1], { root }: Host) =>
      (await import("@docs-sdk-dev/node")).reportDerivations(root, input),
  }),
  defineOperation({
    id: "docs.derivations.page",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Read one page of derivations. Continue with the same filters, source snapshot and nextCursor.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...derivationInput,
      dependentRequired: { cursor: ["expectedSnapshot"] },
      properties: {
        ...derivationInput.properties,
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
      ...derivationOutput,
      required: [...derivationOutput.required, "reportRevision", "total"],
      properties: {
        ...derivationOutput.properties,
        reportRevision: sha256,
        total: offset,
        nextCursor: text,
      },
    },
    run: async (input: Parameters<typeof derivationsPage>[1], { root }: Host) =>
      (await import("./derivations.js")).derivationsPage(root, input),
  }),
  defineOperation({
    id: "docs.derivations.plan",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary: "Review the exact source and target revisions to acknowledge as a batch.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...derivationSelection,
      properties: {
        ...derivationSelection.properties,
        sourceReview: {
          ...text,
          description:
            "The sourceReview returned by a report with the same selection before editing.",
        },
      },
    },
    output: {
      type: "object",
      required: ["snapshotRevision", "rows"],
      properties: { snapshotRevision: sha256, rows: derivationRows, review: text },
    },
    run: async (input: Parameters<typeof planDerivationConfirmation>[1], { root }: Host) =>
      (await import("@docs-sdk-dev/node")).planDerivationConfirmation(root, input),
  }),
  defineOperation({
    id: "docs.derivations.migrate",
    version: 1,
    reads: ["output", "upstream"],
    projectCode: "none",
    summary:
      "Export a derivation lock that preserves the source revisions recorded by a legacy publication.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      required: ["publication"],
      properties: { publication: text },
    },
    output: {
      type: "object",
      required: ["schemaVersion", "acknowledgements"],
      properties: {
        schemaVersion: { enum: [1] },
        acknowledgements: {
          type: "object",
          additionalProperties: {
            type: "object",
            additionalProperties: derivationPin,
          },
        },
      },
    },
    run: async ({ publication }: { publication: string }, { root }: Host) =>
      (await import("./derivation-migration.js")).migrateDerivations(root, publication),
  }),
  defineOperation({
    id: "docs.derivations.confirm",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Acknowledge a reviewed batch after revalidating sources, targets, and the acknowledgement lock.",
    effect: "write",
    changes: ["sources", "host-state"],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      required: ["review"],
      properties: { review: text },
    },
    output: {
      type: "object",
      required: ["status", "applied"],
      properties: {
        status: { enum: ["applied", "already_current"] },
        applied: { type: "boolean" },
        file: text,
      },
    },
    run: async ({ review }: { review: string }, { root }: Host) =>
      (await import("@docs-sdk-dev/node")).confirmDerivations(root, review),
  }),
]
