import { projectReadingChoices } from "@docs-sdk-dev/reader"
import { readFileSync } from "node:fs"
import {
  checkContracts,
  defineOperation,
  documentMarkdown,
  encodeSemanticShards,
  executeOperation,
  sectionEntityId,
  sectionMarkdown,
  variantId,
  type Context,
  type Identity,
  type JsonSchema,
} from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { createReader } from "@docs-sdk-dev/reader"
import { contextualSearch, readingContext } from "@docs-sdk-dev/reader"
import { createRetrieval } from "@docs-sdk-dev/reader/retrieval"
import type { WebPublication } from "./web-publication-reader.js"
import { createProtocolServer, type Message } from "./mcp-protocol.js"
import { digest } from "./digest.js"
import { mountMarkdown } from "./site-mount.js"

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string }
const text: JsonSchema = { type: "string", minLength: 1 }
const context: JsonSchema = { type: "object", additionalProperties: { type: "string" } }
const read = {
  version: 1,
  effect: "read",
  changes: [],
  reads: ["output"],
  projectCode: "none",
  idempotent: true,
} as const

function publicationHost(publication: WebPublication, signal: AbortSignal) {
  const { documents, search, semantic } = publication
  const manifest = { ...publication.manifest }
  const shards = encodeSemanticShards(semantic, { digest })
  manifest.semantic = shards.pointer
  const files = new Map(shards.files.map((item) => [item.path, item.text]))
  const markdown = (text: string) =>
    manifest.basePath ? mountMarkdown(text, manifest.basePath) : text
  for (const [i, page] of manifest.documents.entries()) {
    const document = documents[i]!
    files.set(page.markdown, markdown(documentMarkdown(document)))
    for (const [j, section] of page.sections.entries())
      files.set(section.markdown, markdown(sectionMarkdown(document.sections[j]!)))
  }
  const readText = async (path: string) => {
    const value = files.get(path)
    if (value === undefined) throw new Error("Publication resource is unavailable.")
    return value
  }
  return {
    manifest,
    readText,
    reader: createReader(manifest, readText),
    retrieval: createRetrieval({ revision: manifest.buildRevision, index: search }),
    signal,
    graph: createSemanticReader(semantic),
    semantic,
  }
}

type Host = ReturnType<typeof publicationHost>
const operations = [
  defineOperation({
    ...read,
    id: "docs.context",
    summary:
      "Read applicable documentation, or resolve a document and edition in the authorized view.",
    input: {
      type: "object",
      additionalProperties: false,
      oneOf: [{ required: ["query"] }, { required: ["document"] }],
      properties: {
        query: text,
        context,
        document: {
          type: "object",
          required: ["scope", "id"],
          additionalProperties: false,
          properties: { scope: text, id: text, dimensions: context },
        },
      },
    },
    output: { type: "object" },
    async run(input: { query?: string; document?: Identity; context?: Context }, host: Host) {
      const { reader, retrieval, manifest, signal } = host
      if (input.document)
        return {
          buildRevision: manifest.buildRevision,
          ...reader.context(input.document, {
            requested: input.context,
            edition: input.document.dimensions,
          }),
        }
      const sections = new Map(
        manifest.documents.flatMap((document) =>
          document.sections.map(
            (section) =>
              [
                variantId(
                  sectionEntityId(document.identity, section.id),
                  document.identity.dimensions,
                ),
                { document, section },
              ] as const,
          ),
        ),
      )
      const requested = readingContext(
        projectReadingChoices(manifest.dimensionDeclarations),
        input.context,
      )
      const filters = manifest.dimensionDeclarations?.length
        ? contextualSearch(manifest, reader, requested).options
        : { context: requested }
      const { hits } = await retrieval.query(input.query!, { ...filters, limit: 3, signal })
      const results = await Promise.all(
        hits.map(async ({ result: hit, rank, citation }) => {
          const selected = sections.get(hit.section)
          const route = (manifest.basePath ?? "") + hit.route
          const result = { ...hit, route, rank, citation: { ...citation, route } }
          if (!selected) return result
          const heading = hit.subheading ? hit.route.split("#")[1] : undefined
          const excerpt = await reader.read(
            selected.document.identity,
            selected.section.id,
            heading,
          )
          const cap = 1600
          return {
            ...result,
            ...(excerpt && {
              markdown: excerpt.markdown.slice(0, cap),
              truncated: excerpt.markdown.length > cap,
              provenance: excerpt.provenance,
            }),
          }
        }),
      )
      return { status: "ok", buildRevision: manifest.buildRevision, results }
    },
  }),
  defineOperation({
    ...read,
    id: "contracts.check",
    summary: "Check documentation contracts on the authorized view.",
    input: { type: "object", additionalProperties: false },
    output: { type: "object" },
    async run(_input: Record<string, never>, host: Host) {
      return checkContracts(host.semantic, host.graph)
    },
  }),
]

export const privateResponseHeaders = {
  "cache-control": "private, no-store",
  vary: "Authorization, Cookie",
  "x-content-type-options": "nosniff",
}

async function requestMessage(request: Request): Promise<Message> {
  const reader = request.body?.getReader()
  if (!reader) throw new SyntaxError("Missing request body.")
  const limit = 128 * 1024
  const decoder = new TextDecoder()
  let json = "",
    bytes = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > limit) throw new RangeError("MCP request exceeds the size limit.")
      json += decoder.decode(value, { stream: true })
    }
    const message: unknown = JSON.parse(json + decoder.decode())
    if (!message || typeof message !== "object" || Array.isArray(message))
      throw new SyntaxError("Expected a JSON-RPC object.")
    return message
  } catch (cause) {
    await reader.cancel().catch(() => {})
    throw cause
  } finally {
    reader.releaseLock()
  }
}

/** Stateless Streamable HTTP MCP. The HTTP host supplies a freshly authorized publication for each call. */
export async function servePublicationMcp(
  request: Request,
  publication: WebPublication,
): Promise<Response> {
  const headers = privateResponseHeaders
  const origin = request.headers.get("origin")
  if (origin && origin !== new URL(request.url).origin)
    return new Response(null, { status: 403, headers })
  if (request.method !== "POST")
    return new Response(null, { status: 405, headers: { ...headers, allow: "POST" } })
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json"
  )
    return new Response(null, { status: 415, headers })

  let message: Message
  try {
    message = await requestMessage(request)
  } catch (error) {
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Invalid JSON-RPC body." } },
      { status: error instanceof RangeError ? 413 : 400, headers },
    )
  }
  if (message.jsonrpc !== "2.0" || typeof message.method !== "string")
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid JSON-RPC request." } },
      { status: 400, headers },
    )
  const host = publicationHost(publication, request.signal)
  const server = createProtocolServer(
    {
      enabled: operations,
      reads: true,
      available: () => operations,
      openWorld: () => false,
      instructions: () =>
        "Use docs_context to read applicable documentation and contracts_check to check visible facts.",
      call: (operation, input) =>
        executeOperation(
          operations,
          { operation: operation.id, input },
          { host, allow: ["read"], allowProjectCode: false, digest },
        ),
      refuse: async () => [],
      publication: async (pin) => (pin === undefined ? host : undefined),
    },
    version,
    request.headers.get("mcp-protocol-version") ?? undefined,
  )
  const body = await server.handle(message)
  return body ? Response.json(body, { headers }) : new Response(null, { status: 202, headers })
}
