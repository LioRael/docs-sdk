import type { HostOperation } from "./operations-contracts.js"
import { relative } from "node:path"
import {
  canonicalJson,
  defineOperation,
  documentEntityId,
  sectionEntityId,
  DocsError,
  type Context,
  type Identity,
} from "@docs-sdk-dev/core"
import { contextualSearch, createReader } from "@docs-sdk-dev/reader"
import type { RetrievalCitation } from "@docs-sdk-dev/reader/retrieval"
import { digest, readArtifactRange } from "@docs-sdk-dev/node/internal/artifacts"
import { chunkOffset, utf8ChunkEnd } from "./read-chunk.js"

import {
  sha256,
  documentIdentity,
  retrievalCitation,
  context,
  buildRevisionPin,
  text,
  provenance,
  offset,
  sourceLine,
  chunkByteLimit,
} from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"
import { publicationFor, verifiedInventory, published } from "./operations-publication-reader.js"

const markdownInventoryPin = {
  ...sha256,
  description:
    "Verify the manifest and selected Markdown against this retained artifact inventory SHA-256.",
}

export const readingOperations: readonly HostOperation[] = [
  defineOperation({
    id: "docs.read",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Read published Markdown by identity or pass { citation: results[i].citation } from docs_context or docs_search to reopen the cited edition and anchor. Null when unavailable.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      oneOf: [{ required: ["identity"] }, { required: ["citation"] }],
      additionalProperties: false,
      properties: {
        citation: retrievalCitation,
        identity: {
          ...documentIdentity,
          description:
            documentIdentity.description +
            ' To read the whole guide, pass docs.read the input {"identity":{"scope":"guide","id":"overview"}}.',
        },
        context: {
          ...context,
          description: "Explicit reading context, including preference Dimensions.",
        },
        expectedBuildRevision: buildRevisionPin,
        expectedInventoryRevision: markdownInventoryPin,
        section: {
          ...text,
          description:
            "Section ID, the part after # in section:<scope>/<id>#<section>, such as props.",
        },
        heading: {
          ...text,
          description:
            "A heading anchor inside the section, such as the part after # in a search result's route when it names a subheading. Requires section.",
        },
      },
    },
    output: {
      type: ["object", "null"],
      required: ["markdown", "buildRevision"],
      properties: {
        markdown: { type: "string" },
        buildRevision: text,
        inventoryRevision: sha256,
      },
    },
    async run(
      {
        identity,
        citation,
        context,
        section,
        heading,
        expectedBuildRevision,
        expectedInventoryRevision,
      }: {
        identity?: Identity
        citation?: RetrievalCitation
        context?: Context
        section?: string
        heading?: string
        expectedBuildRevision?: string
        expectedInventoryRevision?: string
      },
      host: Host,
    ) {
      if (citation) {
        if (
          context ||
          section ||
          heading ||
          (expectedBuildRevision && expectedBuildRevision !== citation.revision) ||
          (expectedInventoryRevision &&
            citation.inventoryRevision &&
            expectedInventoryRevision !== citation.inventoryRevision)
        )
          throw new DocsError(
            "DOCS_OPERATION_INPUT",
            "A citation already selects its context, anchor and revisions.",
            { field: "input.citation" },
          )
        expectedBuildRevision = citation.revision
        expectedInventoryRevision ??= citation.inventoryRevision
      }
      if (heading !== undefined && section === undefined)
        throw new DocsError(
          "DOCS_OPERATION_INPUT",
          "A heading is read within a section; pass section too.",
          { field: "input.heading" },
        )
      const publication = await publicationFor(
        host,
        expectedBuildRevision,
        expectedInventoryRevision,
      )
      const reader =
        "reader" in publication
          ? publication.reader
          : createReader(publication.manifest, publication.readText)
      if (citation) {
        // Look up the published variant instead of parsing an opaque ID into dimensions.
        const { manifest } = publication
        const view = contextualSearch(manifest, reader, citation.context)
        const page = view.documents.get(citation.document)
        if (!page || !view.options.acceptDocument(citation.document)) return null
        const [path, anchor] = citation.route.split("#")
        if (!anchor || (path !== page.route && path !== (manifest.basePath ?? "") + page.route))
          return null
        identity = page.identity
        context = citation.context
        const suffix = citation.document.slice(documentEntityId(identity).length)
        section = reader
          .projection(identity, context)
          ?.sections.find(
            ({ id }) => sectionEntityId(page.identity, id) + suffix === citation.section,
          )?.id
        if (!section) return null
        heading = anchor
      }
      if (!identity) return null
      const requested = context ?? (reader.lookup(identity)?.availability ? {} : undefined)
      const result = await reader.read(identity, section, heading, requested)
      const inventoryRevision = verifiedInventory(publication, expectedInventoryRevision)
      return (
        result && {
          ...result,
          buildRevision: publication.manifest.buildRevision,
          ...(inventoryRevision !== undefined && { inventoryRevision }),
        }
      )
    },
  }),
  defineOperation({
    id: "docs.projection.catalog",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Read the declared delivery contracts of a pinned publication. Older publications return a null catalog.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      required: ["expectedInventoryRevision"],
      properties: { expectedInventoryRevision: markdownInventoryPin },
    },
    output: {
      type: "object",
      required: ["buildRevision", "inventoryRevision", "catalog"],
      properties: {
        buildRevision: text,
        inventoryRevision: sha256,
        catalog: {
          type: ["object", "null"],
          required: ["schemaVersion", "targets"],
          properties: {
            schemaVersion: { enum: [1] },
            targets: {
              type: "array",
              items: {
                type: "object",
                required: [
                  "target",
                  "entityTypes",
                  "relations",
                  "context",
                  "requiredManifestFields",
                  "sourceEvidence",
                ],
                properties: {
                  target: { enum: ["web", "markdown", "semantic", "search"] },
                  entityTypes: {
                    oneOf: [
                      { enum: ["indexed"] },
                      { type: "array", items: { enum: ["document", "section"] } },
                    ],
                  },
                  relations: { enum: ["content-links", "indexed", "omitted"] },
                  context: { enum: ["document-edition", "entity-variant", "section-edition"] },
                  requiredManifestFields: {
                    type: "array",
                    items: { enum: ["documents", "semantic", "search"] },
                  },
                  sourceEvidence: {
                    enum: ["manifest-provenance", "semantic-provenance", "source-paths"],
                  },
                  recordsDocumentLosses: { enum: [true] },
                  codeBlocks: { enum: ["include", "exclude"] },
                },
              },
            },
          },
        },
      },
    },
    async run(
      { expectedInventoryRevision }: { expectedInventoryRevision: string },
      { root }: Host,
    ) {
      const publication = await published(root, undefined, expectedInventoryRevision)
      return "projectionCatalog" in publication
        ? publication.projectionCatalog()
        : {
            buildRevision: publication.manifest.buildRevision,
            inventoryRevision: expectedInventoryRevision,
            catalog: null,
          }
    },
  }),
  defineOperation({
    id: "docs.projections",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Describe the emitted HTML and Markdown for an exact edition in a pinned publication, including recorded projection losses.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      required: ["identity", "expectedInventoryRevision"],
      properties: { identity: documentIdentity, expectedInventoryRevision: markdownInventoryPin },
    },
    output: {
      type: "object",
      required: ["status", "buildRevision", "inventoryRevision"],
      properties: {
        status: { enum: ["found", "not-found"] },
        identity: documentIdentity,
        buildRevision: text,
        inventoryRevision: sha256,
        provenance,
        targets: {
          type: "array",
          items: {
            type: "object",
            required: ["target", "path", "bytes", "sha256", "losses"],
            properties: {
              target: { enum: ["web", "markdown"] },
              path: text,
              href: text,
              bytes: offset,
              sha256,
              losses: {
                type: "array",
                items: {
                  type: "object",
                  required: ["target", "kind", "severity", "source", "message", "section"],
                  properties: {
                    target: { enum: ["web", "markdown"] },
                    kind: text,
                    severity: { enum: ["warning", "info"] },
                    source: { type: "string" },
                    line: sourceLine,
                    message: text,
                    section: text,
                  },
                },
              },
            },
          },
        },
      },
      oneOf: [
        {
          properties: { status: { enum: ["found"] } },
          required: ["identity", "provenance", "targets"],
        },
        { properties: { status: { enum: ["not-found"] } } },
      ],
    },
    async run(
      {
        identity,
        expectedInventoryRevision,
      }: { identity: Identity; expectedInventoryRevision: string },
      { root }: Host,
    ) {
      const publication = await published(root, undefined, expectedInventoryRevision)
      const result =
        "documentProjections" in publication ? publication.documentProjections(identity) : null
      return result
        ? { status: "found", ...result }
        : {
            status: "not-found",
            buildRevision: publication.manifest.buildRevision,
            inventoryRevision: expectedInventoryRevision,
          }
    },
  }),
  defineOperation({
    id: "docs.read.chunk",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Read a bounded UTF-8 Markdown chunk of an exact document edition or section. Concatenate chunks in order. Repeat the selector with nextCursor until it is absent.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["identity"],
      additionalProperties: false,
      properties: {
        identity: documentIdentity,
        context,
        section: text,
        cursor: text,
        expectedBuildRevision: buildRevisionPin,
        expectedInventoryRevision: markdownInventoryPin,
        maxBytes: {
          ...chunkByteLimit,
          description: "Maximum UTF-8 bytes of Markdown per response. Default 8192.",
        },
      },
    },
    output: {
      type: "object",
      required: ["revision", "status"],
      properties: {
        revision: text,
        inventoryRevision: sha256,
        status: { enum: ["found", "not-found"] },
        markdown: { type: "string" },
        nextCursor: text,
      },
    },
    async run(
      {
        identity,
        context,
        section,
        cursor,
        maxBytes = 8192,
        expectedBuildRevision,
        expectedInventoryRevision,
      }: {
        identity: Identity
        context?: Context
        section?: string
        cursor?: string
        maxBytes?: number
        expectedBuildRevision?: string
        expectedInventoryRevision?: string
      },
      { root }: Host,
    ) {
      const publication = await published(root, expectedBuildRevision, expectedInventoryRevision)
      const { directory, manifest } = publication
      const revision = manifest.buildRevision
      const receipt = {
        revision,
        ...(expectedInventoryRevision !== undefined && {
          inventoryRevision: expectedInventoryRevision,
        }),
      }
      const scope = digest(
        canonicalJson([
          revision,
          identity.scope,
          identity.id,
          identity.dimensions ?? {},
          section ?? null,
          ...((context && [context]) || []),
          ...(expectedInventoryRevision === undefined ? [] : [expectedInventoryRevision]),
        ]),
      )
      const invalidCursor = () =>
        new DocsError("DOCS_READ_CURSOR", "Invalid or stale Markdown cursor. Restart the read.", {
          field: "input.cursor",
        })
      const offset = chunkOffset(cursor, scope, invalidCursor)
      const reader =
        "reader" in publication ? publication.reader : createReader(manifest, publication.readText)
      const requested = context ?? (reader.lookup(identity)?.availability ? {} : undefined)
      const doc = reader.projection(identity, requested)
      const target = section === undefined ? doc : doc?.sections.find((item) => item.id === section)
      if (!target) return { ...receipt, status: "not-found" }
      const expected = "artifact" in publication ? publication.artifact(target.markdown) : undefined
      // One lookahead byte distinguishes EOF and identifies a partially read UTF-8 character.
      const bytes = await readArtifactRange(
        directory,
        relative(directory, await publication.artifactPath(target.markdown)),
        offset,
        maxBytes + 1,
        expected,
      )
      if (offset && (!bytes.length || (bytes[0]! & 0xc0) === 0x80)) throw invalidCursor()
      const end = utf8ChunkEnd(bytes, maxBytes)
      if (bytes.length && !end)
        throw new DocsError("DOCS_ARTIFACT_INTEGRITY", "Invalid UTF-8 Markdown.", {
          source: target.markdown,
        })
      const markdown = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
        bytes.subarray(0, end),
      )
      return {
        ...receipt,
        status: "found",
        markdown,
        ...(end < bytes.length && { nextCursor: scope + ":" + (offset + end) }),
      }
    },
  }),
]
