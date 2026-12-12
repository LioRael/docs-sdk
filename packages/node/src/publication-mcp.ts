import { readFileSync } from "node:fs"
import {
  checkContracts,
  defineOperation,
  encodeSemanticShards,
  executeOperation,
  sectionEntityId,
  shardKey,
  variantId,
  type Context,
  type Identity,
  type JsonSchema,
} from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { contextualSearch } from "@docs-sdk-dev/reader"
import { createRetrieval } from "@docs-sdk-dev/reader/retrieval"
import type { WebPublication } from "./web-publication-reader.js"
import { createProtocolServer, type Message } from "./mcp-protocol.js"
import { readContextExcerpt } from "./context-excerpt.js"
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
  const { manifest } = publication
  const mount = (text: string) =>
    manifest.basePath ? mountMarkdown(text, manifest.basePath) : text
  let compiled: ReturnType<typeof createCompiledPublication> | undefined
  const content = () =>
    (compiled ??= createCompiledPublication(publication, { transformMarkdown: mount }))
  let retrieval: ReturnType<typeof createRetrieval> | undefined
  let graph: ReturnType<typeof createSemanticReader> | undefined
  let shards: ReturnType<typeof encodeSemanticShards> | undefined

  return {
    manifest,
    signal,
    get reader() {
      return content().reader
    },
    get retrieval() {
      return (retrieval ??= createRetrieval({
        revision: manifest.buildRevision,
        index: publication.search,
      }))
    },
    get graph() {
      return (graph ??= createSemanticReader(publication.semantic))
    },
    get semantic() {
      return publication.semantic
    },
    resources(uri?: string) {
      if (uri === undefined || !uri.startsWith("docs://semantic/")) {
        return {
          manifest,
          readText: (path: string) => content().readText(path),
          semanticSubjects() {
            const index = publication.semantic
            const subjects = new Set(index.entities.map(({ id }) => shardKey(id)))
            for (const relation of index.relations) {
              subjects.add(shardKey(relation.source))
              subjects.add(shardKey(relation.target))
            }
            return [...subjects]
          },
        }
      }
      shards ??= encodeSemanticShards(publication.semantic, { digest })
      const files = new Map(shards.files.map(({ path, text }) => [path, text]))
      return {
        manifest: { ...manifest, semantic: shards.pointer },
        async readText(path: string) {
          return files.get(path) ?? content().readText(path)
        },
      }
    },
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
        limit: { type: "integer", minimum: 1, maximum: 3 },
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
    async run(
      input: { query?: string; limit?: number; document?: Identity; context?: Context },
      host: Host,
    ) {
      const { reader, manifest, signal } = host
      if (input.document)
        return {
          buildRevision: manifest.buildRevision,
          ...reader.context(input.document, {
            requested: input.context,
            edition: input.document.dimensions,
          }),
        }
      const requested = input.context ?? {}
      const filters = manifest.dimensionDeclarations?.length
        ? contextualSearch(manifest, reader, requested).options
        : { context: requested }
      const { hits } = await host.retrieval.query(input.query!, {
        ...filters,
        limit: input.limit ?? 3,
        signal,
      })
      const results = await Promise.all(
        hits.map(async ({ result: hit, rank, citation }) => {
          const route = (manifest.basePath ?? "") + hit.route
          const result = { ...hit, route, rank, citation: { ...citation, route } }
          const [pathname, anchor] = route.split("#", 2)
          const selected = reader.route(pathname!)
          if (selected.status !== "document") return result
          const { identity } = selected.document
          const projected = reader.projection(identity, hit.context)
          const section = projected?.sections.find(({ id }) => {
            const entity = sectionEntityId(identity, id)
            return (
              hit.section === variantId(entity, identity.dimensions) ||
              hit.section === variantId(entity, hit.context)
            )
          })
          if (!projected || !section) return result
          const excerpt = await readContextExcerpt(
            reader,
            projected,
            section,
            input.query!,
            hit.subheading ? anchor : undefined,
            "locale" in filters ? filters.locale : requested.locale,
          )
          if (!excerpt) return result
          const target = pathname + "#" + (excerpt.heading ?? section.id)
          return {
            ...result,
            route: target,
            subheading: section.headings?.find(({ id }) => id === excerpt.heading)?.text,
            citation: { ...citation, route: target },
            markdown: excerpt.markdown,
            truncated: excerpt.truncated,
            provenance: section.provenance,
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
      publication: async (pin, uri) => (pin === undefined ? host.resources(uri) : undefined),
    },
    version,
    request.headers.get("mcp-protocol-version") ?? undefined,
  )
  const body = await server.handle(message, request.signal)
  return body ? Response.json(body, { headers }) : new Response(null, { status: 202, headers })
}
