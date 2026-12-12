import { type JsonSchema } from "@docs-sdk-dev/core"
import { type PublicationDiffSection } from "./publication-diff.js"

export const none: JsonSchema = { type: "object", additionalProperties: false }

export const text: JsonSchema = { type: "string", minLength: 1 }

export const paths: JsonSchema = { type: "array", items: text }

export const offset: JsonSchema = { type: "integer", minimum: 0 }

export const chunkByteLimit: JsonSchema = { type: "integer", minimum: 4, maximum: 65536 }

export const sourceWriteResult: JsonSchema = {
  type: "object",
  required: ["status", "sourceApplied"],
  properties: {
    status: { enum: ["applied", "already_current"] },
    sourceApplied: { type: "boolean" },
  },
  oneOf: [
    { properties: { status: { enum: ["applied"] }, sourceApplied: { enum: [true] } } },
    { properties: { status: { enum: ["already_current"] }, sourceApplied: { enum: [false] } } },
  ],
}

export const context: JsonSchema = { type: "object", additionalProperties: { type: "string" } }

export const sha256: JsonSchema = { type: "string", pattern: "^[0-9a-f]{64}$" }

export const snapshotPinInput: JsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    expectedSnapshot: {
      ...sha256,
      description: "Require the source snapshot revision returned by docs.validate.",
    },
  },
}

export const sourceLine: JsonSchema = { type: "integer", minimum: 1 }

export const buildRevisionPin: JsonSchema = {
  ...text,
  description: "Require this published build revision, as returned by search or document reads.",
}

export type SemanticPins = {
  expectedRevision?: string
  expectedBuildRevision?: string
  expectedInventoryRevision?: string
}

export const evidence: JsonSchema = { enum: ["declared", "extracted", "inferred"] }

export const provenance: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["source"],
    properties: {
      source: { type: "string" },
      revision: { type: "string" },
      symbol: { type: "string" },
      evidence,
      layer: { enum: ["template", "collection", "entry"] },
      position: { enum: ["before", "body", "after"] },
      range: {
        type: "object",
        required: ["start", "end"],
        properties: { start: { type: "integer" }, end: { type: "integer" } },
      },
      extractor: {
        type: "object",
        required: ["name", "version"],
        properties: { name: { type: "string" }, version: { type: "string" } },
      },
      git: {
        type: "object",
        required: ["source", "commit", "path", "ownership"],
        properties: {
          source: { type: "string" },
          commit: { type: "string" },
          path: { type: "string" },
          ownership: { enum: ["upstream"] },
        },
      },
    },
  },
}

export const externalReference: JsonSchema = {
  type: "object",
  required: ["project", "inventoryRevision", "entity"],
  properties: { project: text, inventoryRevision: text, entity: text, context },
}

export const documentIdentity: JsonSchema = {
  type: "object",
  required: ["scope", "id"],
  additionalProperties: false,
  description:
    "A document entity document:<scope>/<id> is read as { scope, id }. dimensions select the edition and must match it exactly.",
  properties: {
    scope: { ...text, description: "Path before the last slash, such as components." },
    id: { ...text, description: "Last path segment, such as disclosure." },
    dimensions: {
      ...context,
      description:
        'The edition, such as { "locale": "fr", "version": "v1" }. Omit for pages without editions.',
    },
  },
}

const diffRoute: JsonSchema = {
  type: "object",
  required: ["key", "before", "after"],
  properties: {
    key: text,
    before: { type: ["string", "null"] },
    after: { type: ["string", "null"] },
  },
}

export const changeKind: JsonSchema = { enum: ["added", "modified", "removed"] }

export const entityChange = { variant: text, change: changeKind, causes: paths }

export const diffRows = {
  artifacts: {
    type: "object",
    required: ["path", "change"],
    properties: { path: text, change: changeKind },
  },
  pages: diffRoute,
  redirects: diffRoute,
  documents: {
    type: "object",
    required: ["entity", "variant", "context", "change", "sections", "causes"],
    properties: {
      entity: text,
      variant: text,
      context,
      title: { type: "string" },
      route: { type: "string" },
      change: changeKind,
      causes: paths,
      sections: {
        type: "array",
        items: {
          type: "object",
          required: ["id", "change"],
          properties: { id: text, change: changeKind },
        },
      },
    },
  },
  dependants: {
    type: "object",
    required: ["document", "causes"],
    properties: { document: text, causes: paths },
  },
  entities: {
    type: "object",
    required: ["type", "variant", "change", "causes"],
    properties: { type: text, ...entityChange },
  },
  relations: {
    type: "object",
    required: ["id", "source", "target", "change", "causes"],
    properties: { id: text, source: text, target: text, change: changeKind, causes: paths },
  },
  evidence: {
    type: "object",
    required: ["kind", "id", "causes"],
    properties: { kind: { enum: ["entity", "relation"] }, id: text, causes: paths },
  },
  externalReferences: {
    type: "object",
    required: ["source", "target", "change"],
    properties: { source: text, target: externalReference, change: { enum: ["added", "removed"] } },
  },
} satisfies Record<PublicationDiffSection, JsonSchema>

export const impactSections = [
  "changes",
  "documents",
  "entities",
  "relations",
  "evidence",
  "dependants",
  "externalReferences",
  "assetDependants",
  "sourceAssets",
  "sourceReceipts",
  "removedRoutes",
  "unchecked",
] as const
export type ImpactSection = (typeof impactSections)[number]

export const retrievalCitation: JsonSchema = {
  type: "object",
  description: "Pass one complete results[i].citation from docs_context or docs_search unchanged.",
  required: ["revision", "document", "section", "route", "context", "sources"],
  additionalProperties: false,
  properties: {
    revision: text,
    inventoryRevision: sha256,
    document: text,
    section: text,
    route: text,
    context,
    sources: paths,
  },
}
