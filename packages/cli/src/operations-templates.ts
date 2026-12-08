import type { HostOperation } from "./operations-contracts.js"
import { defineOperation, type JsonSchema } from "@docs-sdk-dev/core"
import type { inspectPage, plan, readPlanContent } from "./templates.js"

import {
  text,
  offset,
  snapshotPinInput,
  documentIdentity,
  provenance,
  paths,
  sha256,
  chunkByteLimit,
  sourceWriteResult,
} from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"

const planPageInput: JsonSchema = {
  type: "object",
  required: ["planId"],
  additionalProperties: false,
  properties: { planId: text, offset, limit: { type: "integer", minimum: 1, maximum: 100 } },
}

const templateInspectInput: JsonSchema = {
  ...snapshotPinInput,
  required: ["binding"],
  properties: { ...snapshotPinInput.properties, binding: text },
}

const templateConsumers: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["key", "identity", "route", "mode", "omitted", "sections"],
    properties: {
      key: text,
      identity: documentIdentity,
      route: text,
      mode: { enum: ["template", "replacement", "markdown"] },
      customOrder: { type: "boolean" },
      omitted: {
        type: "array",
        items: {
          type: "object",
          required: ["id", "reason", "provenance", "restore"],
          properties: {
            id: text,
            reason: { enum: ["omit"] },
            provenance,
            restore: {
              type: "object",
              required: ["field", "value"],
              properties: { field: text, value: { enum: [false] } },
            },
          },
        },
      },
      sections: {
        type: "array",
        items: {
          type: "object",
          required: ["id", "provenance"],
          properties: { id: text, title: { type: "string" }, provenance },
        },
      },
    },
  },
}

const planImpactRows: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["key", "identity", "route", "changed", "reason", "before", "after"],
    properties: {
      key: text,
      identity: documentIdentity,
      route: text,
      changed: { type: "boolean" },
      before: paths,
      after: paths,
      reason: {
        enum: [
          "document-added",
          "document-removed",
          "section-order",
          "document-changed",
          "whole-page-replacement",
          "entry-order-override",
          "same-output",
        ],
      },
    },
  },
}

const artifactDigest: JsonSchema = {
  type: "object",
  required: ["bytes", "sha256"],
  properties: { bytes: offset, sha256 },
}

const validatedTargets: JsonSchema = {
  type: "array",
  items: {
    type: "string",
    pattern: "^(web|markdown|manifest|semantic|search|delivery/[a-z][a-z0-9-]*)$",
  },
}

const templatePlanOutput: JsonSchema = {
  type: "object",
  required: ["status"],
  properties: {
    status: { enum: ["ready", "no_changes", "invalid", "incomplete"] },
    planId: sha256,
    sourceReview: {
      type: "object",
      required: ["file", "snapshot", "sourceRevision", "candidateRevision", "review"],
      properties: {
        file: text,
        snapshot: sha256,
        sourceRevision: sha256,
        candidateRevision: sha256,
        review: sha256,
      },
    },
    write: {
      type: "object",
      required: ["file", "beforeRevision", "afterRevision"],
      properties: {
        file: text,
        beforeRevision: sha256,
        afterRevision: sha256,
      },
    },
    preconditions: {
      type: "object",
      required: ["readSetDigest", "toolchainRevision"],
      properties: {
        readSetDigest: sha256,
        toolchainRevision: sha256,
      },
    },
    validation: {
      type: "object",
      required: ["mode", "requiredTargets", "errors"],
      properties: {
        mode: { enum: ["full"] },
        requiredTargets: validatedTargets,
        errors: { enum: [0] },
      },
    },
    impact: {
      type: "object",
      required: [
        "coverage",
        "considered",
        "changed",
        "unchanged",
        "unchangedByReason",
        "preview",
        "omittedFromPreview",
      ],
      properties: {
        coverage: { enum: ["complete"] },
        considered: offset,
        changed: offset,
        unchanged: offset,
        unchangedByReason: { type: "object", additionalProperties: offset },
        preview: planImpactRows,
        omittedFromPreview: offset,
      },
    },
    diff: {
      type: "object",
      required: ["configuration"],
      properties: {
        artifacts: offset,
        configuration: {
          type: "object",
          required: ["before", "after"],
          properties: {
            before: { type: ["array", "null"], items: text },
            after: paths,
          },
        },
      },
    },
    diagnostics: {
      type: "array",
      items: {
        type: "object",
        required: ["code", "severity", "message"],
        properties: {
          code: text,
          severity: { enum: ["error"] },
          message: { type: "string" },
        },
      },
    },
  },
  oneOf: [
    {
      properties: { status: { enum: ["ready"] } },
      required: ["planId", "write", "preconditions", "validation", "impact", "diff"],
    },
    { properties: { status: { enum: ["no_changes"] } } },
    { properties: { status: { enum: ["invalid", "incomplete"] } }, required: ["diagnostics"] },
  ],
}

export const templatesOperations: readonly HostOperation[] = [
  defineOperation({
    id: "template.inspect",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Describe a template binding: sections, effective order, editable schema and consumers.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: templateInspectInput,
    output: {
      type: "object",
      required: ["schemaVersion", "binding", "snapshot", "template", "consumers"],
      properties: {
        schemaVersion: { enum: [1] },
        binding: text,
        snapshot: sha256,
        template: {
          type: "object",
          properties: {
            targets: validatedTargets,
            contract: {
              type: "object",
              properties: {
                entityType: text,
                requiredProjections: { type: "array", items: { enum: ["web", "markdown"] } },
              },
            },
          },
        },
        consumers: templateConsumers,
      },
    },
    run: async (
      { binding, expectedSnapshot }: { binding: string; expectedSnapshot?: string },
      { root }: Host,
    ) => (await import("./templates.js")).inspect(root, binding, expectedSnapshot),
  }),
  defineOperation({
    id: "template.inspect.page",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Read bounded consumer rows for a template binding. Continue with the binding, returned snapshot as expectedSnapshot, and nextCursor.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...templateInspectInput,
      dependentRequired: { cursor: ["expectedSnapshot"] },
      properties: {
        ...templateInspectInput.properties,
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Consumers per page. Default 25.",
        },
        cursor: text,
      },
    },
    output: {
      type: "object",
      required: ["binding", "snapshot", "templateId", "reportRevision", "total", "consumers"],
      properties: {
        binding: text,
        snapshot: sha256,
        templateId: text,
        reportRevision: sha256,
        total: offset,
        consumers: templateConsumers,
        nextCursor: text,
      },
    },
    run: async (input: Parameters<typeof inspectPage>[1], { root }: Host) =>
      (await import("./templates.js")).inspectPage(root, input),
  }),
  defineOperation({
    id: "template.plan",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Validate a section.move against every output and save the exact candidate. Requires the snapshot from inspect.",
    effect: "write",
    changes: ["host-state"],
    idempotent: false,
    input: {
      type: "object",
      required: ["schemaVersion", "binding", "expectedSnapshot", "operation"],
      additionalProperties: false,
      properties: {
        schemaVersion: { enum: [1] },
        binding: text,
        expectedSnapshot: text,
        artifactDiff: {
          type: "boolean",
          description:
            "Compare both complete deliveries and retain changed artifact hashes for paged review.",
        },
        operation: {
          type: "object",
          required: ["type", "section", "before"],
          additionalProperties: false,
          properties: { type: { enum: ["section.move"] }, section: text, before: text },
        },
      },
    },
    output: templatePlanOutput,
    run: async (input: Parameters<typeof plan>[1], { root }: Host) =>
      (await import("./templates.js")).plan(root, input),
  }),
  defineOperation({
    id: "template.preview",
    version: 1,
    reads: ["host-state"],
    projectCode: "none",
    summary:
      "Read a page of the saved document impact for a reviewed plan, including shared bindings.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: planPageInput,
    output: {
      type: "object",
      required: ["planId", "total", "offset", "rows", "nextOffset"],
      properties: {
        planId: sha256,
        total: offset,
        offset,
        nextOffset: { type: ["integer", "null"], minimum: 0 },
        rows: planImpactRows,
      },
    },
    run: async (
      { planId, offset, limit }: { planId: string; offset?: number; limit?: number },
      { root }: Host,
    ) => (await import("./templates.js")).preview(root, planId, offset, limit),
  }),
  defineOperation({
    id: "template.artifacts",
    version: 1,
    reads: ["host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Read a page of added, modified and removed delivery artifacts captured with template.plan artifactDiff.",
    input: planPageInput,
    output: {
      type: "object",
      required: ["planId", "total", "offset", "rows", "nextOffset"],
      properties: {
        planId: sha256,
        total: offset,
        offset,
        nextOffset: { type: ["integer", "null"], minimum: 0 },
        rows: {
          type: "array",
          items: {
            type: "object",
            required: ["path", "change"],
            properties: {
              path: text,
              change: { enum: ["added", "modified", "removed"] },
              before: artifactDigest,
              after: artifactDigest,
            },
          },
        },
      },
    },
    run: async (
      { planId, offset, limit }: { planId: string; offset?: number; limit?: number },
      { root }: Host,
    ) => (await import("./templates.js")).planArtifacts(root, planId, offset, limit),
  }),
  defineOperation({
    id: "template.inputs",
    version: 1,
    reads: ["host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Page through the captured project paths and revisions a saved plan checks at apply. Includes the combined declared environment digest when present.",
    input: planPageInput,
    output: {
      type: "object",
      required: ["planId", "snapshot", "total", "offset", "rows", "nextOffset"],
      properties: {
        planId: text,
        snapshot: text,
        environmentRevision: text,
        total: offset,
        offset,
        nextOffset: { type: ["integer", "null"], minimum: 0 },
        rows: {
          type: "array",
          items: {
            type: "object",
            required: ["path", "revision"],
            properties: { path: text, revision: text },
          },
        },
      },
    },
    run: async (
      { planId, offset, limit }: { planId: string; offset?: number; limit?: number },
      { root }: Host,
    ) => (await import("./templates.js")).planInputs(root, planId, offset, limit),
  }),
  defineOperation({
    id: "template.read",
    version: 1,
    reads: ["host-state"],
    projectCode: "none",
    summary:
      "Read saved before or after configuration bytes or a changed document's Markdown. Continue with the same selector and nextCursor.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["planId", "target", "side"],
      additionalProperties: false,
      properties: {
        planId: sha256,
        side: { enum: ["before", "after"] },
        target: { enum: ["configuration", "markdown"] },
        key: {
          ...text,
          description: "Document key returned by template.preview. Required for Markdown.",
        },
        cursor: text,
        maxBytes: {
          ...chunkByteLimit,
          description: "Maximum UTF-8 bytes of text per response. Default 8192.",
        },
      },
      oneOf: [
        { properties: { target: { enum: ["configuration"] } } },
        { properties: { target: { enum: ["markdown"] } }, required: ["key"] },
      ],
    },
    output: {
      type: "object",
      required: ["planId", "target", "side", "revision", "bytes", "text"],
      properties: {
        planId: sha256,
        target: { enum: ["configuration", "markdown"] },
        side: { enum: ["before", "after"] },
        revision: sha256,
        bytes: offset,
        text: { type: "string" },
        file: text,
        key: text,
        nextCursor: text,
      },
    },
    run: async (input: Parameters<typeof readPlanContent>[1], { root }: Host) =>
      (await import("./templates.js")).readPlanContent(root, input),
  }),
  defineOperation({
    id: "template.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary: "Write a ready plan's candidate bytes if its inputs are unchanged. Does not rebuild.",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    input: {
      type: "object",
      required: ["planId"],
      additionalProperties: false,
      properties: { planId: { type: "string", pattern: "^[a-f0-9]{64}$" } },
    },
    output: {
      ...sourceWriteResult,
      required: ["status", "sourceApplied", "artifactsPublished"],
      properties: { ...sourceWriteResult.properties, artifactsPublished: { enum: [false] } },
    },
    run: async ({ planId }: { planId: string }, { root }: Host) =>
      (await import("./templates.js")).apply(root, planId),
  }),
]
