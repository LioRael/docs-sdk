import { defineOperation } from "@docs-sdk-dev/core"
import type { Host, HostOperation } from "./operations-contracts.js"
import { sha256, sourceLine, text } from "./operations-schemas.js"

export const guideOperations: readonly HostOperation[] = [
  defineOperation({
    id: "guides.verify",
    version: 1,
    summary:
      "Run a trusted Markdown tutorial in a temporary project and check shared interactions across example variants.",
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    effect: "write",
    changes: ["host-state"],
    idempotent: false,
    input: {
      type: "object",
      additionalProperties: false,
      required: ["source"],
      properties: {
        source: { ...text, description: "Project-relative Markdown guide." },
        allowExecute: {
          type: "boolean",
          description: "Require explicit consent to run trusted project code.",
        },
        expectedDigest: { ...sha256, description: "Reviewed SHA-256 of the guide bytes." },
      },
    },
    output: {
      type: "object",
      required: ["schemaVersion", "status", "source", "digest", "environment", "steps"],
      properties: {
        schemaVersion: { enum: [1] },
        status: { enum: ["pass", "fail"] },
        source: text,
        digest: sha256,
        environment: { type: "object", required: ["node", "cli", "platform", "arch"] },
        steps: {
          type: "array",
          items: {
            type: "object",
            required: ["kind", "line", "status"],
            properties: {
              kind: { enum: ["write", "validate", "build", "expect", "interact"] },
              line: sourceLine,
              status: { enum: ["passed", "failed", "skipped"] },
              detail: text,
              file: text,
              digest: sha256,
              snapshotRevision: sha256,
              buildRevision: sha256,
              inventoryRevision: sha256,
              variants: {
                type: "array",
                items: {
                  type: "object",
                  required: ["framework", "context", "source", "checks", "environment"],
                },
              },
            },
          },
        },
      },
    },
    async run(input: import("./verify-guide.js").GuideRequest, host: Host) {
      return (await import("./verify-guide.js")).verifyGuide(input, host)
    },
  }),
]
