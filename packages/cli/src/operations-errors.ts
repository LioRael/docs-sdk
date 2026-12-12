import { defineOperation } from "@docs-sdk-dev/core"
import type { HostOperation } from "./operations-contracts.js"
import { paths, text } from "./operations-schemas.js"
import { lookupErrors } from "./error-guide.js"

export const errorOperations: readonly HostOperation[] = [
  defineOperation({
    id: "docs.error",
    version: 1,
    reads: ["host-state"],
    projectCode: "none",
    summary:
      "Find recovery instructions for diagnostic codes in a pasted message using this CLI release.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      required: ["message"],
      properties: {
        message: {
          ...text,
          description: "A diagnostic code or a message containing one or more codes.",
        },
      },
    },
    output: {
      type: "object",
      additionalProperties: false,
      required: ["status", "version", "matches", "unknown"],
      properties: {
        status: { enum: ["found", "unknown"] },
        version: text,
        matches: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["code", "recovery", "url"],
            properties: { code: text, recovery: text, example: text, url: text },
          },
        },
        unknown: paths,
      },
    },
    async run({ message }: { message: string }) {
      return lookupErrors(message)
    },
  }),
]
