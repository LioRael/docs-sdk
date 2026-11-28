import { readFileSync } from "node:fs"
import { createInterface } from "node:readline"
import { canonicalJson, DocsError, documentEntityId, editionLabel, variantId, type Manifest, type Operation, type OperationEffect } from "@docs-sdk-dev/core"
import { createSemanticLoader } from "@docs-sdk-dev/core/reader"
import { audit, execute, operations, published } from "./operations.js"
import { digest } from "./project.js"

/**
 * Model Context Protocol adapter over the operation registry. It speaks the tools and resources subsets of MCP
 * (initialize, ping, tools/list, tools/call, resources/list, resources/read) as newline-delimited JSON-RPC on stdio.
 * Resources expose published Markdown editions and semantic subjects as read-only context. Tools are generated from operation contracts, so
 * MCP stays an adapter: every call goes through `execute`, with the same permission checks and audit log as the CLI.
 */

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
/** Newest first. A client requesting one of these gets it back; any other request gets the newest. */
export const protocolVersions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const
/** Structured tool output (outputSchema, structuredContent) exists from this protocol version on. */
const structuredSince = "2025-06-18"

type Id = string | number
type Message = { jsonrpc?: string; id?: Id | null; method?: string; params?: Record<string, unknown> }
type Response = { jsonrpc: "2.0"; id: Id | null } & ({ result: unknown } | { error: { code: number; message: string; data?: unknown } })

export const toolName = (operation: string) => operation.replaceAll(".", "_")

const resourceUri = (document: Manifest["documents"][number]) => `docs://site/${document.markdown}`
const subjectUri = (subject: string) => "docs://semantic/" + encodeURIComponent(subject)
function resource(document: Manifest["documents"][number]) {
  const edition = editionLabel(document.identity.dimensions)
  return { uri: resourceUri(document), name: variantId(documentEntityId(document.identity), document.identity.dimensions),
    title: edition ? `${document.title} (${edition})` : document.title, mimeType: "text/markdown",
    ...(document.description ? { description: document.description } : {}) }
}

async function resourcePublication(root: string, inventoryRevision?: string) {
  try {
    return await published(root, undefined, inventoryRevision)
  } catch (error) {
    if (error instanceof DocsError && error.code === "DOCS_BUILD_MISSING") return undefined
    throw error
  }
}

function tool(operation: Operation, structured: boolean) {
  const objectOutput = operation.output.type === "object"
  return {
    name: toolName(operation.id),
    title: operation.id,
    description: `${operation.summary} Effect: ${operation.effect}${operation.changes.length ? `, changes ${operation.changes.join(", ")}` : ""}.`,
    inputSchema: operation.input,
    ...(operation.reads && { _meta: { "docs-sdk.dev/reads": operation.reads } }),
    ...(structured && objectOutput ? { outputSchema: operation.output } : {}),
    annotations: {
      readOnlyHint: operation.effect === "read",
      // A write here replaces published output or one reviewed source file; neither deletes user data.
      destructiveHint: false,
      idempotentHint: operation.idempotent,
      openWorldHint: operation.projectCode !== "none",
    },
  }
}

interface McpOptions { root: string; allow: readonly OperationEffect[]; allowProjectCode?: boolean }

export function createMcpServer(options: McpOptions) {
  const reads = options.allow.includes("read")
  const writes = options.allow.includes("write")
  const available = operations.filter(operation => options.allow.includes(operation.effect) && (writes || !operation.changes.length)
    && (options.allowProjectCode !== false || operation.projectCode === "none"))
  let negotiated: string = protocolVersions[0]
  const reply = (id: Id | null, result: unknown): Response => ({ jsonrpc: "2.0", id, result })
  const fail = (id: Id | null, code: number, message: string, data?: unknown): Response =>
    ({ jsonrpc: "2.0", id, error: { code, message, ...(data === undefined ? {} : { data }) } })

  /** Handle one parsed message. Notifications return undefined; requests return exactly one response. */
  async function handle(message: Message): Promise<Response | undefined> {
    const isRequest = message?.id !== undefined && message.id !== null
    if (message?.jsonrpc !== "2.0" || typeof message.method !== "string")
      return isRequest ? fail(message.id!, -32600, "Invalid JSON-RPC request.") : undefined
    if (!isRequest) return undefined
    const id = message.id!
    const params = message.params ?? {}
    if (!reads && (message.method === "resources/list" || message.method === "resources/read"))
      return fail(id, -32601, `Method ${message.method} requires read permission.`)
    switch (message.method) {
      case "initialize": {
        const requested = String(params.protocolVersion ?? "")
        negotiated = (protocolVersions as readonly string[]).includes(requested) ? requested : protocolVersions[0]
        return reply(id, {
          protocolVersion: negotiated,
          capabilities: { tools: { listChanged: false }, ...(reads && { resources: { listChanged: false, subscribe: false } }) },
          serverInfo: { name: "docs-sdk", title: "Docs SDK", version },
          instructions: "Docs SDK operations for this project. " + (reads ? "Entity IDs: document:<scope>/<id>, section:<scope>/<id>#<section>, "
            + "component:<scope>/<id>, prop:<scope>/<id>#<name>, symbol:<file>#<export>, example:<file>. Contexts such as "
            + "{\"version\":\"v1\",\"locale\":\"fr\"} select editions. Use semantic_entities to discover provider facts by type or subject prefix. For a question, use docs_search: "
            + "it ranks sections for a question and returns their section and document IDs. semantic_trace returns the facts (data) and sources of everything "
            + "an entity is built from in one call; semantic_entity resolves one entity and lists its relations; docs_read returns "
            + "Markdown for document:<scope>/<id> as {scope, id}. "
            + (options.allowProjectCode === false ? "Project-code execution is disabled. " : "docs_impact explains what a change affects; contracts_check runs documentation contracts. ")
            + "Each published page is also a resource (docs://site/content/...): attach it to read the whole page. Attach a docs://semantic/ resource for one subject’s facts, sources and relations. "
            + "Results quote their sources; prefer them over guessing." : "")
            + (available.some(operation => operation.effect === "write") ? " Write tools change project files or published output; plan before apply." : ""),
        })
      }
      case "ping": return reply(id, {})
      case "tools/list": return reply(id, { tools: available.map(operation => tool(operation, negotiated >= structuredSince)) })
      case "tools/call": {
        if (params.arguments !== undefined && (!params.arguments || typeof params.arguments !== "object" || Array.isArray(params.arguments)))
          return fail(id, -32602, "Tool arguments must be an object.")
        const name = String(params.name ?? "")
        const operation = operations.find(item => toolName(item.id) === name)
        if (!operation) return fail(id, -32602, `Unknown tool ${name}.`)
        if (!available.includes(operation)) {
          const restricted = options.allowProjectCode === false && operation.projectCode !== "none"
          const diagnostics = [{ code: restricted ? "DOCS_PROJECT_CODE_DENIED" : "DOCS_OPERATION_DENIED", severity: "error",
            message: restricted ? `${name} requires permission to execute project code.` : `${name} requires ${options.allow.includes(operation.effect) ? "write" : operation.effect} permission.` }]
          if (operation.changes.length) await audit(options.root, { operation: operation.id, version: operation.version, effect: operation.effect,
            changes: operation.changes, request: digest(canonicalJson({ operation: operation.id, input: params.arguments ?? {} })), status: "denied", diagnostics: diagnostics.map(item => item.code) })
          return reply(id, { content: [{ type: "text", text: JSON.stringify({ status: "denied", diagnostics }, null, 2) }], isError: true })
        }
        const response = await execute(options.root, { operation: operation.id, input: params.arguments ?? {} }, options.allow, options.allowProjectCode)
        const ok = response.status === "ok"
        const body = ok ? response.result : { status: response.status, diagnostics: response.diagnostics }
        const structured = ok && negotiated >= structuredSince && operation.output.type === "object"
        return reply(id, { content: [{ type: "text", text: JSON.stringify(body, null, 2) }],
          ...(structured ? { structuredContent: response.result } : {}), isError: !ok })
      }
      case "resources/list": {
        // Before the first build there is nothing published to offer; that is an empty list, not an error.
        const site = await resourcePublication(options.root)
        const documents = site ? site.manifest.documents : []
        const pointer = site?.manifest.semantic
        const subjects = pointer?.schemaVersion === 2 ? Object.keys(pointer.shards).sort() : []
        const count = documents.length + subjects.length
        const version = site && digest(site.manifest.buildRevision)
        const size = 100
        let start = 0
        if (params.cursor !== undefined) {
          const match = typeof params.cursor === "string" && /^([0-9a-f]{64}):([1-9][0-9]{0,14})$/.exec(params.cursor)
          if (!match || match[1] !== version || Number(match[2]) >= count)
            return fail(id, -32602, "Invalid or stale resource cursor. Restart the listing.")
          start = Number(match[2])
        }
        const end = start + size
        const resources = [
          ...documents.slice(start, end).map(resource),
          ...subjects.slice(Math.max(0, start - documents.length), Math.max(0, end - documents.length)).map(subject => ({
            uri: subjectUri(subject), name: subject, title: subject, mimeType: "application/json" })),
        ]
        return reply(id, { resources, ...(end < count && { nextCursor: version + ":" + end }) })
      }
      case "resources/read": {
        const uri = String(params.uri ?? "")
        const pin = /^(.+)\?inventoryRevision=([a-f0-9]{64})$/.exec(uri)
        const resource = pin?.[1] ?? uri
        try {
          const site = await resourcePublication(options.root, pin?.[2])
          // Resolve only recorded resource URIs, including for pinned reads.
          const pointer = site?.manifest.semantic
          if (site && pointer?.schemaVersion === 2 && resource.startsWith("docs://semantic/")) {
            const subject = Object.keys(pointer.shards).find(key => subjectUri(key) === resource)
            if (subject !== undefined) {
              const reader = createSemanticLoader(pointer, site.readText, { digest })
              const graph = await reader.subject(subject)
              return reply(id, { contents: [{ uri, mimeType: "application/json", text: JSON.stringify({ subject, revision: reader.revision, ...graph }) }] })
            }
          }
          const document = site?.manifest.documents.find(item => resourceUri(item) === resource)
          if (!site || !document) return fail(id, -32002, `Resource not found: ${uri}`, { uri })
          return reply(id, { contents: [{ uri, mimeType: "text/markdown", text: await site.readText(document.markdown) }] })
        } catch (error) {
          if (pin && error instanceof DocsError && error.code === "DOCS_ARTIFACT_INTEGRITY")
            return fail(id, -32603, "Resource publication verification failed.", { uri, ...error.diagnostic() })
          throw error
        }
      }
      default: return fail(id, -32601, `Method ${message.method} is not supported.`)
    }
  }
  return { handle, tools: () => available.map(operation => tool(operation, negotiated >= structuredSince)) }
}

/** Serve on stdio until the client closes stdin. Only protocol messages go to stdout. */
export async function serveMcp(options: McpOptions) {
  const server = createMcpServer(options)
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })
  const pending = new Set<Promise<void>>()
  for await (const line of lines) {
    if (!line.trim()) continue
    const task = (async () => {
      let message: Message
      try { message = JSON.parse(line) } catch {
        process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error." } }) + "\n")
        return
      }
      try {
        const response = await server.handle(message)
        if (response) process.stdout.write(JSON.stringify(response) + "\n")
      } catch (error) {
        process.stderr.write(`docs-sdk mcp: ${error instanceof Error ? error.stack : String(error)}\n`)
        if (message?.id !== undefined && message.id !== null) process.stdout.write(JSON.stringify(
          { jsonrpc: "2.0", id: message.id, error: { code: -32603, message: "Internal error." } }) + "\n")
      }
    })()
    pending.add(task)
    void task.finally(() => pending.delete(task))
  }
  await Promise.all(pending)
}
