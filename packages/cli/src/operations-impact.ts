import type { HostOperation } from "./operations-contracts.js"
import { defineOperation, type JsonSchema } from "@docs-sdk-dev/core"
import type { check, checkPage } from "./check.js"
import type { impact, impactPage } from "./impact.js"

import {
  sha256,
  text,
  snapshotPinInput,
  offset,
  paths,
  provenance,
  changeKind,
  diffRows,
  entityChange,
  impactSections,
  type ImpactSection,
} from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"

const baselineReceiptSchema: JsonSchema = {
  type: "object",
  required: ["snapshot", "buildRevision"],
  properties: {
    snapshot: sha256,
    buildRevision: text,
    directory: text,
    inventoryRevision: sha256,
  },
}

const contractCheckInput: JsonSchema = {
  ...snapshotPinInput,
  dependentRequired: { against: ["baselinePin"], baselinePin: ["against"] },
  properties: {
    ...snapshotPinInput.properties,
    changed: { type: "boolean" },
    base: {
      ...text,
      description:
        "Git revision for a changed check. Match retained publication inputs or check all entities.",
    },
    against: {
      ...text,
      description:
        "Compare against this published directory instead of the active local build. Requires baselinePin.",
    },
    baselinePin: {
      ...sha256,
      description: "Verified artifact inventory revision of the explicit baseline.",
    },
  },
}

const contractCheckOutput = {
  type: "object",
  required: [
    "schemaVersion",
    "status",
    "checked",
    "summary",
    "findings",
    "scope",
    "snapshotRevision",
  ],
  properties: {
    schemaVersion: { enum: [1] },
    status: { enum: ["pass", "fail"] },
    checked: offset,
    snapshotRevision: sha256,
    baseCommit: text,
    affected: paths,
    scope: {
      type: "object",
      required: ["mode"],
      properties: {
        mode: { enum: ["all", "changed"] },
        reason: text,
        changes: offset,
        entities: offset,
      },
    },
    baseline: baselineReceiptSchema,
    summary: {
      type: "object",
      required: ["errors", "warnings", "waived"],
      properties: { errors: offset, warnings: offset, waived: offset },
    },
    findings: {
      type: "array",
      items: {
        type: "object",
        required: ["contract", "severity", "entity", "message", "evidence"],
        properties: {
          contract: text,
          severity: { enum: ["error", "warning"] },
          entity: text,
          message: { type: "string" },
          evidence: provenance,
          waived: text,
        },
      },
    },
  },
} satisfies JsonSchema

const impactInput: JsonSchema = {
  ...snapshotPinInput,
  dependentRequired: { baselinePin: ["against"] },
  properties: {
    ...snapshotPinInput.properties,
    mode: {
      enum: ["semantic", "files"],
      description: "Semantic mode (default) compares facts. Files mode uses file attribution.",
    },
    against: {
      ...text,
      description:
        "Compare with another build's published directory instead of the last local build. Semantic mode only.",
    },
    baselinePin: {
      ...sha256,
      description: "Require this artifact inventory revision for the explicit baseline directory.",
    },
  },
}

const impactAsset: JsonSchema = {
  type: "object",
  required: ["path", "change", "documents"],
  properties: {
    path: text,
    change: changeKind,
    documents: {
      type: "array",
      items: {
        type: "object",
        required: ["route", "sections"],
        properties: { route: text, sections: paths },
      },
    },
  },
}

const impactRows = {
  changes: {
    type: "object",
    required: ["path", "change", "attribution"],
    properties: { ...diffRows.artifacts.properties, attribution: text, dependants: offset },
  },
  documents: {
    ...diffRows.documents,
    required: ["entity", "variant", "context", "sections", "causes"],
    properties: {
      ...diffRows.documents.properties,
      sections: {
        type: "array",
        items: { oneOf: [text, diffRows.documents.properties.sections.items] },
      },
    },
  },
  entities: { ...diffRows.entities, required: ["type", "variant"] },
  relations: diffRows.relations,
  evidence: diffRows.evidence,
  dependants: diffRows.dependants,
  externalReferences: diffRows.externalReferences,
  assetDependants: impactAsset,
  sourceAssets: text,
  sourceReceipts: text,
  removedRoutes: text,
  unchecked: text,
} satisfies Record<ImpactSection, JsonSchema>

const impactSection: JsonSchema = {
  enum: impactSections,
  description: "Select one section of the impact report.",
}

const impactSummary = {
  current: sha256,
  baseline: baselineReceiptSchema,
  mode: { enum: ["semantic", "files"] },
  coverage: { enum: ["complete", "conservative"] },
  recommendation: { enum: ["none", "rebuild-affected", "rebuild-all"] },
} satisfies Record<string, JsonSchema>

const impactHeader = {
  ...impactSummary,
  environmentChanged: { type: "boolean" },
  shardsRead: offset,
  navigation: { type: "boolean" },
  contractsChanged: { type: "boolean" },
  contractPolicyChanged: { type: "boolean" },
  presentationChanged: { type: "boolean" },
  fallback: { type: "object" },
} satisfies Record<string, JsonSchema>

export const impactOperations: readonly HostOperation[] = [
  defineOperation({
    id: "docs.review",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    summary:
      "Review a pinned publication against current sources, organize maintenance tasks, and check the documentation quality gate.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...snapshotPinInput,
      required: ["against", "baselinePin"],
      properties: {
        ...snapshotPinInput.properties,
        against: text,
        baselinePin: sha256,
        gate: { enum: ["report", "errors", "strict"] },
      },
    },
    output: {
      type: "object",
      required: [
        "schemaVersion",
        "status",
        "gate",
        "snapshotRevision",
        "impact",
        "contracts",
        "tasks",
      ],
      properties: {
        schemaVersion: { enum: [1] },
        status: { enum: ["pass", "fail"] },
        gate: {
          type: "object",
          required: ["policy", "reasons"],
          properties: { policy: { enum: ["report", "errors", "strict"] }, reasons: paths },
        },
        snapshotRevision: sha256,
        impact: { type: "object" },
        contracts: { type: "object" },
        tasks: {
          type: "array",
          items: {
            type: "object",
            required: ["action", "target"],
            properties: {
              action: { enum: ["restore-route", "review-document", "repair-contract"] },
              target: text,
              sectionIds: paths,
              changedSources: paths,
              dependencyCauses: paths,
              finding: { type: "object" },
            },
          },
        },
      },
    },
    async run(input: import("./maintenance.js").DocumentationReviewOptions, { root }: Host) {
      const { documentationReview } = await import("./maintenance.js")
      return documentationReview(root, input)
    },
  }),
  defineOperation({
    id: "docs.impact",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    summary:
      "Explain changes to documents, sections, entities and their public asset links. Semantic mode compares facts and section content; files mode attributes changes to the published sources and asset links.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: impactInput,
    output: {
      type: "object",
      required: [
        "mode",
        "current",
        "baseline",
        "coverage",
        "recommendation",
        "changes",
        "documents",
        "entities",
      ],
      properties: {
        ...impactSummary,
        assetDependants: { type: "array", items: impactAsset },
        changes: { type: "array", items: impactRows.changes },
        documents: { type: "array", items: impactRows.documents },
        entities: {
          type: "object",
          additionalProperties: {
            type: "array",
            items: {
              oneOf: [
                text,
                {
                  type: "object",
                  required: ["variant", "change", "causes"],
                  properties: entityChange,
                },
              ],
            },
          },
        },
      },
    },
    run: async (input: NonNullable<Parameters<typeof impact>[1]>, { root }: Host) =>
      (await import("./impact.js")).impact(root, input),
  }),
  defineOperation({
    id: "docs.impact.page",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    summary:
      "Read one page of an impact section. Continue with the same options, the returned current snapshot as expectedSnapshot, and nextCursor.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...impactInput,
      required: ["section"],
      dependentRequired: { ...impactInput.dependentRequired, cursor: ["expectedSnapshot"] },
      properties: {
        ...impactInput.properties,
        section: impactSection,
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
      required: [
        "mode",
        "current",
        "baseline",
        "coverage",
        "recommendation",
        "reportRevision",
        "section",
        "total",
        "items",
      ],
      properties: {
        ...impactHeader,
        reportRevision: sha256,
        section: impactSection,
        total: offset,
        items: { type: "array" },
        nextCursor: text,
      },
      oneOf: Object.entries(impactRows).map(([section, items]) => ({
        properties: { section: { enum: [section] }, items: { type: "array", items } },
      })),
    },
    run: async (input: Parameters<typeof impactPage>[1], { root }: Host) =>
      (await import("./impact.js")).impactPage(root, input),
  }),
  defineOperation({
    id: "contracts.check",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    summary:
      "Check documentation contracts, optionally only for what changed since the last build.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: contractCheckInput,
    output: contractCheckOutput,
    run: async (input: NonNullable<Parameters<typeof check>[1]>, { root }: Host) =>
      (await import("./check.js")).check(root, input),
  }),
  defineOperation({
    id: "contracts.check.page",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    summary:
      "Read bounded pages of contract findings. Continue with the same request, the returned snapshotRevision as expectedSnapshot, and nextCursor.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...contractCheckInput,
      dependentRequired: { ...contractCheckInput.dependentRequired, cursor: ["expectedSnapshot"] },
      properties: {
        ...contractCheckInput.properties,
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Findings per page. Default 25.",
        },
        cursor: text,
      },
    },
    output: {
      ...contractCheckOutput,
      required: [...contractCheckOutput.required, "reportRevision", "total"],
      properties: {
        ...contractCheckOutput.properties,
        reportRevision: sha256,
        total: offset,
        nextCursor: text,
      },
    },
    run: async (input: Parameters<typeof checkPage>[1], { root }: Host) =>
      (await import("./check.js")).checkPage(root, input),
  }),
]
