import { defineOperation } from "@docs-sdk-dev/core"
import type { Host, HostOperation } from "./operations-contracts.js"
import { context, paths, sha256, text } from "./operations-schemas.js"
import type { connectProject } from "./project-context.js"
import type { UpgradeInput } from "./upgrade-guide.js"

export const projectOperations: readonly HostOperation[] = [
  defineOperation({
    id: "docs.connect",
    version: 1,
    effect: "read",
    changes: [],
    reads: ["sources", "upstream"],
    projectCode: "none",
    idempotent: true,
    summary:
      "Infer reading preferences locally, create a guide URL and optionally preview a starter page.",
    input: {
      type: "object",
      additionalProperties: false,
      properties: { from: text, url: text, context, guide: text, adapt: { type: "boolean" } },
    },
    output: {
      type: "object",
      required: ["context", "dependencies", "installed", "warnings", "url"],
      properties: {
        context,
        dependencies: context,
        installed: context,
        unresolved: paths,
        reading: {
          type: "object",
          required: ["context", "status", "checks"],
          properties: {
            context,
            status: { type: "string", enum: ["match", "review", "conflict", "unmatched"] },
            guide: {
              type: "object",
              required: ["id", "href", "title"],
              properties: { id: text, href: text, title: text, description: text },
            },
            checks: {
              type: "array",
              items: {
                type: "object",
                required: ["package", "source", "required", "status"],
                properties: {
                  package: text,
                  source: text,
                  required: text,
                  status: text,
                  observed: text,
                },
              },
            },
            command: text,
          },
        },
        warnings: paths,
        url: text,
        path: text,
        diff: text,
      },
    },
    async run(input: Parameters<typeof connectProject>[1], host: Host) {
      return (await import("./project-context.js")).connectProject(host, input)
    },
  }),
  defineOperation({
    id: "docs.upgrade-guide",
    version: 1,
    effect: "read",
    changes: [],
    reads: ["sources", "upstream"],
    projectCode: "required",
    idempotent: true,
    summary:
      "Compare two installed documentation releases and check selected TypeScript consumers for upgrade issues.",
    input: {
      type: "object",
      additionalProperties: false,
      required: ["package", "before", "after"],
      properties: {
        package: text,
        before: text,
        after: text,
        beforePin: sha256,
        afterPin: sha256,
        context,
        files: paths,
        migration: text,
        examples: paths,
      },
    },
    output: {
      type: "object",
      required: [
        "software",
        "before",
        "after",
        "changes",
        "checks",
        "removedEditions",
        "guides",
        "markdown",
      ],
      properties: {
        software: text,
        before: { type: "object" },
        after: { type: "object" },
        context,
        changes: { type: "array" },
        checks: { type: "array" },
        removedEditions: { type: "array" },
        guides: { type: "array" },
        markdown: text,
      },
    },
    async run(input: UpgradeInput, host: Host) {
      return (await import("./upgrade-guide.js")).upgradeGuide(host.root, input)
    },
  }),
]
