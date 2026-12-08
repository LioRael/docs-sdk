import type { HostOperation } from "./operations-contracts.js"
import {
  canonicalJson,
  relationTypes,
  defineOperation,
  DocsError,
  type Context,
  type JsonSchema,
  type RelationType,
} from "@docs-sdk-dev/core"
import { digest } from "@docs-sdk-dev/node/internal/artifacts"

import {
  text,
  buildRevisionPin,
  sha256,
  context,
  provenance,
  externalReference,
  evidence,
  type SemanticPins,
  offset,
} from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"
import { semantic } from "./operations-publication-reader.js"

const semanticRevision: JsonSchema = {
  ...text,
  description: "Require this semantic index revision, as returned by semantic queries.",
}

const semanticPins = {
  expectedRevision: semanticRevision,
  expectedBuildRevision: buildRevisionPin,
  expectedInventoryRevision: {
    ...sha256,
    description:
      "Verify the published manifest and consulted semantic shards against this retained artifact inventory SHA-256.",
  },
}

const entityInput: JsonSchema = {
  type: "object",
  required: ["id"],
  additionalProperties: false,
  properties: {
    id: { ...text, description: "Entity ID, such as component:components/button." },
    context,
    ...semanticPins,
  },
}

const variant: JsonSchema = {
  type: "object",
  required: ["variantId", "context", "revision", "provenance"],
  properties: {
    variantId: text,
    context,
    revision: text,
    factRevision: text,
    provenanceRevision: text,
    provenance,
    data: { description: "The provider's facts for this variant." },
    externalReferences: { type: "array", items: externalReference },
  },
}

const contexts: JsonSchema = { type: "array", items: context }

const resolutionSchema = (value: JsonSchema): JsonSchema => ({
  type: "object",
  required: ["status"],
  properties: {
    status: { enum: ["exact", "unsupported-context", "ambiguous", "not-found"] },
    value,
    available: contexts,
    candidates: contexts,
  },
  oneOf: [
    { properties: { status: { enum: ["exact"] } }, required: ["value"] },
    { properties: { status: { enum: ["unsupported-context"] } }, required: ["available"] },
    { properties: { status: { enum: ["ambiguous"] } }, required: ["candidates"] },
    { properties: { status: { enum: ["not-found"] } } },
  ],
})

const entityResolution = resolutionSchema(variant)

const relationName = {
  type: "string" as const,
  pattern: `^(?:${relationTypes.join("|")}|[a-z][a-z0-9.-]*/[a-z][a-z0-9-]*)$`,
}

const traceResolution = resolutionSchema({
  type: "array",
  items: {
    type: "object",
    required: ["entity", "type", "variant", "provenance"],
    properties: {
      entity: text,
      type: text,
      variant: text,
      provenance,
      data: { description: "The resolved variant's facts." },
      via: {
        type: "object",
        required: ["relation", "type", "from"],
        properties: {
          relation: text,
          type: relationName,
          from: text,
          fromVariant: text,
        },
      },
    },
  },
})

const relationList: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["id", "type", "source", "target", "evidence", "provenance"],
    properties: {
      id: text,
      type: relationName,
      source: text,
      target: text,
      evidence,
      context,
      targetContext: context,
      order: { type: "number" },
      factRevision: text,
      provenanceRevision: text,
      provenance,
    },
  },
}

export const semanticsOperations: readonly HostOperation[] = [
  defineOperation({
    id: "semantic.entities",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Discover published entity IDs, types and contexts by subject prefix or type. Read an ID with semantic.entity.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      properties: {
        subjectPrefix: text,
        type: text,
        ...semanticPins,
        limit: { type: "integer", minimum: 1, maximum: 100 },
        cursor: text,
      },
    },
    output: {
      type: "object",
      required: ["revision", "entities"],
      properties: {
        revision: text,
        inventoryRevision: sha256,
        nextCursor: text,
        entities: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "type", "contexts"],
            properties: { id: text, type: text, contexts },
          },
        },
      },
    },
    async run(
      {
        subjectPrefix = "",
        type,
        limit = 25,
        cursor,
        ...pins
      }: SemanticPins & {
        subjectPrefix?: string
        type?: string
        limit?: number
        cursor?: string
      },
      host: Host,
    ) {
      const { reader, receipt } = await semantic(host, pins)
      const cursorFor = (id: string) =>
        digest(
          canonicalJson([
            receipt.revision,
            subjectPrefix,
            type ?? null,
            id,
            ...(receipt.inventoryRevision === undefined ? [] : [receipt.inventoryRevision]),
          ]),
        ) +
        ":" +
        id
      const after = cursor?.slice(65)
      if (cursor !== undefined && (!after || cursor !== cursorFor(after)))
        throw new DocsError(
          "DOCS_ENTITY_CURSOR",
          "Invalid or stale entity cursor. Restart the query.",
          { field: "input.cursor" },
        )
      const entities = []
      for await (const entity of reader.entities({ subjectPrefix, type, after })) {
        if (entities.length === limit)
          return { ...receipt, entities, nextCursor: cursorFor(entities[limit - 1]!.id) }
        entities.push({
          id: entity.id,
          type: entity.type,
          contexts: entity.variants.map((variant) => variant.context),
        })
      }
      return { ...receipt, entities }
    },
  }),
  defineOperation({
    id: "semantic.entity",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary: "Resolve an entity variant for a context, with optional inline relations.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...entityInput,
      properties: {
        ...entityInput.properties,
        includeRelations: {
          type: "boolean",
          description:
            "Return incoming and outgoing relations inline. Defaults to true. Set false to read relations separately with semantic.relations.",
        },
      },
    },
    output: {
      type: "object",
      required: ["id", "status", "revision"],
      properties: {
        id: text,
        revision: text,
        inventoryRevision: sha256,
        status: { enum: ["found", "not-found"] },
        type: text,
        resolution: entityResolution,
        relations: {
          type: "object",
          required: ["out", "in"],
          properties: { out: relationList, in: relationList },
        },
      },
      oneOf: [
        { properties: { status: { enum: ["found"] } }, required: ["type", "resolution"] },
        { properties: { status: { enum: ["not-found"] } } },
      ],
    },
    async run(
      {
        id,
        context = {},
        includeRelations = true,
        ...pins
      }: SemanticPins & {
        id: string
        context?: Context
        includeRelations?: boolean
      },
      host: Host,
    ) {
      const { reader, receipt, factContext } = await semantic(host, pins)
      context = factContext(id, context)
      const entity = await reader.entity(id)
      if (!entity) return { id, status: "not-found" as const, ...receipt }
      return {
        id,
        status: "found" as const,
        ...receipt,
        type: entity.type,
        resolution: await reader.resolve(id, context),
        ...(includeRelations && {
          relations: {
            out: await reader.relations(id, { context }),
            in: await reader.relations(id, { direction: "in", context }),
          },
        }),
      }
    },
  }),
  defineOperation({
    id: "semantic.relations",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Page through incoming or outgoing relations in one published semantic index. Reuse nextCursor with the same entity, direction, type and context.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...entityInput,
      properties: {
        ...entityInput.properties,
        direction: { enum: ["out", "in"] },
        type: relationName,
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Relations per page. Default 25.",
        },
        cursor: text,
      },
    },
    output: {
      type: "object",
      required: ["revision", "id", "status", "relations", "total"],
      properties: {
        revision: text,
        inventoryRevision: sha256,
        id: text,
        status: { enum: ["found", "not-found"] },
        relations: relationList,
        total: { type: "integer", minimum: 0 },
        nextCursor: text,
      },
    },
    async run(
      {
        id,
        context = {},
        direction = "out",
        type,
        limit = 25,
        cursor,
        ...pins
      }: SemanticPins & {
        id: string
        context?: Context
        direction?: "out" | "in"
        type?: RelationType
        limit?: number
        cursor?: string
      },
      host: Host,
    ) {
      const { reader, receipt } = await semantic(host, pins)
      const scope = digest(
        canonicalJson([
          receipt.revision,
          id,
          context,
          direction,
          type ?? null,
          ...(receipt.inventoryRevision === undefined ? [] : [receipt.inventoryRevision]),
        ]),
      )
      let offset = 0
      if (cursor !== undefined) {
        const match = /^([0-9a-f]{64}):([1-9][0-9]{0,14})$/.exec(cursor)
        if (!match || match[1] !== scope)
          throw new DocsError(
            "DOCS_RELATION_CURSOR",
            "Invalid or stale relation cursor. Restart the query.",
            { field: "input.cursor" },
          )
        offset = Number(match[2])
      }
      const entity = await reader.entity(id)
      const relations = await reader.relations(id, { direction, type, context })
      if (offset && offset >= relations.length)
        throw new DocsError("DOCS_RELATION_CURSOR", "Relation cursor is outside the result set.", {
          field: "input.cursor",
        })
      const end = offset + limit
      return {
        ...receipt,
        id,
        status: entity ? "found" : "not-found",
        total: relations.length,
        relations: relations.slice(offset, end),
        ...(end < relations.length && { nextCursor: scope + ":" + end }),
      }
    },
  }),
  defineOperation({
    id: "semantic.trace",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Follow derivedFrom and contains from an entity to the facts it is built from. Each step has the entity's data and its source provenance (file, revision, lines).",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...entityInput,
      properties: {
        ...entityInput.properties,
        includeEditions: {
          type: "boolean",
          description:
            "Also follow derivesFrom, variantOf and supersedes relations with an explicit target edition.",
        },
        maxSteps: {
          type: "integer",
          minimum: 1,
          description:
            "Maximum number of entity/context pairs, including the start. Exceeding the limit returns DOCS_TRACE_LIMIT.",
        },
      },
    },
    output: {
      ...traceResolution,
      required: ["id", "status", "shardsRead", "revision"],
      properties: {
        ...traceResolution.properties,
        id: text,
        shardsRead: offset,
        revision: text,
        inventoryRevision: sha256,
      },
    },
    async run(
      {
        id,
        context = {},
        maxSteps,
        includeEditions,
        ...pins
      }: SemanticPins & {
        id: string
        context?: Context
        maxSteps?: number
        includeEditions?: boolean
      },
      host: Host,
    ) {
      const { reader, receipt, factContext } = await semantic(host, pins)
      return {
        id,
        ...receipt,
        ...(await reader.trace(id, factContext(id, context), { maxSteps, includeEditions })),
        shardsRead: reader.loaded().length,
      }
    },
  }),
]
