import { defineOperation, type JsonSchema } from "@docs-sdk-dev/core"
import { proposalSchema } from "./autopilot-agent.js"
import type { RunInput } from "./autopilot.js"
import type { Host, HostOperation } from "./operations-contracts.js"
import { none, offset, paths, sha256, snapshotPinInput, text } from "./operations-schemas.js"

const reviewed: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["review"],
  properties: { review: sha256 },
}
const rows = (
  properties: Record<string, JsonSchema>,
  required = Object.keys(properties),
): JsonSchema => ({
  type: "array",
  items: { type: "object", required, properties },
})
const title = { type: "string" } as const
const locations = rows(
  {
    kind: { enum: ["prose", "example", "api"] },
    line: offset,
    column: offset,
    blockLine: offset,
    occurrence: offset,
    value: text,
    arguments: offset,
  },
  ["kind", "line", "column", "blockLine", "occurrence", "value"],
)
const status = { enum: ["ready", "review", "clear", "fail"] }
const state = { enum: ["planned", "pending", "applied", "reverted"] }
const summary = { review: sha256, at: text, status, state, documents: offset, request: text }
const output: JsonSchema = {
  type: "object",
  required: [
    "schemaVersion",
    "review",
    "at",
    "status",
    "state",
    "mode",
    "snapshot",
    "configRevision",
    "candidateSnapshot",
    "documents",
    "pages",
    "comparisons",
    "changes",
    "findings",
    "files",
    "checks",
  ],
  properties: {
    ...summary,
    schemaVersion: { enum: [1] },
    mode: { enum: ["sdk", "markdown"] },
    snapshot: sha256,
    configRevision: { oneOf: [sha256, { type: "null" }] },
    candidateSnapshot: sha256,
    pages: offset,
    comparisons: rows({ repository: text, base: text, revision: sha256, files: paths }),
    changes: rows(
      {
        kind: text,
        repository: text,
        file: text,
        line: offset,
        name: text,
        before: title,
        after: title,
      },
      ["kind", "repository", "file", "name", "line"],
    ),
    findings: rows(
      {
        kind: text,
        severity: { enum: ["error", "warning", "info"] },
        message: title,
        file: text,
        line: offset,
        target: text,
        change: offset,
        locations,
        code: text,
      },
      ["kind", "severity", "message"],
    ),
    files: rows({ file: text, before: { type: ["string", "null"] }, after: title, reasons: paths }),
    checks: rows({ name: text, status: { enum: ["pass", "fail", "skipped"] }, detail: title }, [
      "name",
      "status",
    ]),
    baseline: { type: "object", required: ["buildRevision", "coverage", "inventoryRevision"] },
    agent: {
      type: "object",
      required: ["provider", "summary", "attempts", "bytes", "sources", "omittedPages"],
      properties: {
        provider: text,
        summary: title,
        attempts: offset,
        bytes: offset,
        sources: paths,
        omittedPages: offset,
        tokens: offset,
      },
    },
    feedback: { type: "object", required: ["buildRevision", "dataset"] },
  },
}

export const autopilotOperations: readonly HostOperation[] = [
  defineOperation({
    id: "autopilot.init",
    version: 1,
    summary: "Create docs.autopilot.json for Docs SDK or Markdown if missing.",
    effect: "write",
    reads: ["sources"],
    changes: ["sources", "host-state"],
    projectCode: "none",
    idempotent: true,
    input: none,
    output: {
      type: "object",
      required: ["status", "file", "config"],
      properties: {
        status: { enum: ["created", "already_current"] },
        file: text,
        config: { type: "object" },
      },
    },
    async run(_input: unknown, { root }: Host) {
      return (await import("./autopilot-config.js")).initializeAutopilot(root)
    },
  }),
  defineOperation({
    id: "autopilot.run",
    version: 1,
    summary:
      "Check docs and save edits for review. Pass --agent to include selected sources in the agent request.",
    effect: "write",
    reads: ["sources", "host-state", "output", "upstream"],
    changes: ["host-state"],
    projectCode: "required",
    idempotent: false,
    input: {
      ...snapshotPinInput,
      dependentRequired: {
        against: ["baselinePin"],
        baselinePin: ["against"],
        examples: ["allowExecute"],
      },
      properties: {
        ...snapshotPinInput.properties,
        since: text,
        code: paths,
        request: text,
        against: text,
        baselinePin: sha256,
        insights: text,
        proposal: proposalSchema.jsonSchema,
        agent: { type: "boolean" },
        allowExecute: { type: "boolean" },
        examples: { type: "boolean" },
      },
    },
    output,
    async run(input: RunInput, { root, signal }: Host) {
      return (await import("./autopilot.js")).runAutopilot(root, input, signal)
    },
  }),
  defineOperation({
    id: "autopilot.history",
    version: 1,
    summary: "List local runs with their review IDs and results.",
    effect: "read",
    reads: ["host-state"],
    changes: [],
    projectCode: "none",
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      properties: { limit: { type: "integer", minimum: 1, maximum: 100 } },
    },
    output: {
      type: "object",
      required: ["runs", "total"],
      properties: {
        total: offset,
        runs: rows({ ...summary, findings: offset, files: offset }, [
          "review",
          "at",
          "status",
          "state",
          "documents",
          "findings",
          "files",
        ]),
      },
    },
    async run({ limit }: { limit?: number }, { root }: Host) {
      return (await import("./autopilot-store.js")).runHistory(root, limit)
    },
  }),
  defineOperation({
    id: "autopilot.show",
    version: 1,
    summary: "Read a saved review with local source text, edits, questions and checks.",
    effect: "read",
    reads: ["host-state"],
    changes: [],
    projectCode: "none",
    idempotent: true,
    input: reviewed,
    output,
    async run({ review }: { review: string }, { root }: Host) {
      return (await import("./autopilot-store.js")).showRun(root, review)
    },
  }),
  defineOperation({
    id: "autopilot.references",
    version: 1,
    summary: "Locate current references for a saved review and show local no-change decisions.",
    effect: "read",
    reads: ["host-state", "sources", "upstream"],
    changes: [],
    projectCode: "none",
    idempotent: true,
    input: reviewed,
    output: {
      type: "object",
      required: ["references", "outdated"],
      properties: {
        references: rows(
          {
            finding: offset,
            line: offset,
            revision: sha256,
            fingerprint: sha256,
            confirmed: { type: "boolean" },
            locations,
            parameter: {
              type: "object",
              required: ["name", "declaration", "position"],
              properties: { name: text, declaration: text, position: offset, initial: text },
            },
          },
          ["finding", "line", "revision", "fingerprint", "confirmed", "locations"],
        ),
        outdated: { type: "array", items: offset },
      },
    },
    async run({ review }: { review: string }, { root, signal }: Host) {
      return (await import("./autopilot-decisions.js")).reviewReferences(root, review, signal)
    },
  }),
  defineOperation({
    id: "autopilot.acknowledge",
    version: 1,
    summary: "Confirm a current reference needs no edit or undo that local decision.",
    effect: "write",
    reads: ["host-state", "sources", "upstream"],
    changes: ["host-state"],
    projectCode: "none",
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      required: ["review", "finding", "fingerprint"],
      properties: {
        review: sha256,
        finding: offset,
        fingerprint: sha256,
        undo: { type: "boolean" },
      },
    },
    output: {
      type: "object",
      required: ["finding", "confirmed"],
      properties: { finding: offset, confirmed: { type: "boolean" } },
    },
    async run(
      input: { review: string; finding: number; fingerprint: string; undo?: boolean },
      { root }: Host,
    ) {
      return (await import("./autopilot-decisions.js")).acknowledgeReference(root, input)
    },
  }),
  ...(["apply", "revert"] as const).map((action) =>
    defineOperation({
      id: "autopilot." + action,
      version: 1,
      summary:
        action === "apply"
          ? "Apply a verified review to unchanged files. Run docs build to publish."
          : "Restore source files if the applied snapshot is current.",
      effect: "write",
      reads: ["sources", "host-state", ...(action === "apply" ? ["upstream" as const] : [])],
      changes: ["sources", "host-state"],
      projectCode: "required",
      idempotent: true,
      input: reviewed,
      output: {
        type: "object",
        required: ["status", "sourceApplied", "review"],
        properties: {
          status: { enum: [action === "apply" ? "applied" : "reverted", "already_current"] },
          sourceApplied: { type: "boolean" },
          review: sha256,
        },
      },
      async run({ review }: { review: string }, { root }: Host) {
        return (await import("./autopilot-store.js")).applyRun(root, review, action === "revert")
      },
    }),
  ),
]
