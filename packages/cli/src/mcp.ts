import { readFileSync } from "node:fs"
import { createInterface } from "node:readline"
import { canonicalJson, DocsError, documentEntityId, editionLabel, executeOperation, variantId, type JsonSchema, type Manifest, type Operation, type OperationEffect,
  type OperationResponse } from "@docs-sdk-dev/core"
import { createSemanticLoader } from "@docs-sdk-dev/core/reader"
import { audit, execute, operations, projectOperations, published, type Host } from "./operations.js"
import { digest } from "@docs-sdk-dev/node/internal/project"
import { openRemoteSite, type RemoteSiteOptions } from "./remote-site.js"

/**
 * Model Context Protocol adapter over the operation registry. It speaks the tools and resources subsets of MCP
 * (initialize, ping, tools/list, tools/call, resources/list, resources/read) as newline-delimited JSON-RPC on stdio.
 * Resources expose published Markdown editions and semantic subjects as read-only context. Tools are generated from operation contracts, so
 * MCP stays an adapter: every call goes through `executeOperation`, with the same schema and permission checks as the CLI.
 * A local server reads the project's build; a remote server reads a deployed static site through the same read operations.
 */

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
/** Newest first. A client requesting one of these gets it back; any other request gets the newest. */
export const protocolVersions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const
/** Structured tool output (outputSchema, structuredContent) exists from this protocol version on. */
const structuredSince = "2025-06-18"

type Id = string | number
type Message = { jsonrpc?: string; id?: Id | null; method?: string; params?: Record<string, unknown> }
type Response = { jsonrpc: "2.0"; id: Id | null } & ({ result: unknown } | { error: { code: number; message: string; data?: unknown } })
type Publication = { manifest: Manifest; readText(path: string): Promise<string> }

export const toolName = (operation: string) => operation.replaceAll(".", "_")

const resourceUri = (document: Manifest["documents"][number]) => `docs://site/${document.markdown}`
const subjectUri = (subject: string) => "docs://semantic/" + encodeURIComponent(subject)
function resource(document: Manifest["documents"][number]) {
  const edition = editionLabel(document.identity.dimensions)
  return { uri: resourceUri(document), name: variantId(documentEntityId(document.identity), document.identity.dimensions),
    title: edition ? `${document.title} (${edition})` : document.title, mimeType: "text/markdown",
    ...(document.description ? { description: document.description } : {}) }
}

function tool(operation: Operation, structured: boolean, openWorld: boolean) {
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
      openWorldHint: openWorld,
    },
  }
}

/** What differs between a local project server and a remote site server; the protocol handling is shared. */
interface ServerSpec {
  /** Tools the server knows. A call to another name is an unknown tool. */
  enabled: readonly Operation[]
  /** Tools the server offers now. */
  available(): readonly Operation[] | Promise<readonly Operation[]>
  /** Whether published resources and read tools are offered at all. */
  reads: boolean
  instructions(available: readonly Operation[]): string
  openWorld(operation: Operation): boolean
  call(operation: Operation, input: unknown): Promise<OperationResponse>
  /** Explain why a known tool is not offered, as a tool error. */
  refuse(operation: Operation, input: unknown): Promise<{ code: string; severity: "error"; message: string }[]>
  /** The publication behind resources: the active one, or the one with this inventory SHA-256. Undefined before the first build. */
  publication(inventoryRevision?: string): Promise<Publication | undefined>
}

function createProtocolServer(spec: ServerSpec) {
  let negotiated: string = protocolVersions[0]
  const reply = (id: Id | null, result: unknown): Response => ({ jsonrpc: "2.0", id, result })
  const fail = (id: Id | null, code: number, message: string, data?: unknown): Response =>
    ({ jsonrpc: "2.0", id, error: { code, message, ...(data === undefined ? {} : { data }) } })
  const describe = (operation: Operation) => tool(operation, negotiated >= structuredSince, spec.openWorld(operation))

  /** Handle one parsed message. Notifications return undefined; requests return exactly one response. */
  async function handle(message: Message): Promise<Response | undefined> {
    const isRequest = message?.id !== undefined && message.id !== null
    if (message?.jsonrpc !== "2.0" || typeof message.method !== "string")
      return isRequest ? fail(message.id!, -32600, "Invalid JSON-RPC request.") : undefined
    if (!isRequest) return undefined
    const id = message.id!
    const params = message.params ?? {}
    if (!spec.reads && (message.method === "resources/list" || message.method === "resources/read"))
      return fail(id, -32601, `Method ${message.method} requires read permission.`)
    switch (message.method) {
      case "initialize": {
        const requested = String(params.protocolVersion ?? "")
        negotiated = (protocolVersions as readonly string[]).includes(requested) ? requested : protocolVersions[0]
        return reply(id, {
          protocolVersion: negotiated,
          capabilities: { tools: { listChanged: false }, ...(spec.reads && { resources: { listChanged: false, subscribe: false } }) },
          serverInfo: { name: "docs-sdk", title: "Docs SDK", version },
          instructions: spec.instructions(await spec.available()),
        })
      }
      case "ping": return reply(id, {})
      case "tools/list": return reply(id, { tools: (await spec.available()).map(describe) })
      case "tools/call": {
        if (params.arguments !== undefined && (!params.arguments || typeof params.arguments !== "object" || Array.isArray(params.arguments)))
          return fail(id, -32602, "Tool arguments must be an object.")
        const name = String(params.name ?? "")
        const operation = spec.enabled.find(item => toolName(item.id) === name)
        if (!operation) return fail(id, -32602, `Unknown tool ${name}.`)
        const input = params.arguments ?? {}
        if (!(await spec.available()).includes(operation)) {
          const diagnostics = await spec.refuse(operation, input)
          return reply(id, { content: [{ type: "text", text: JSON.stringify({ status: "denied", diagnostics }, null, 2) }], isError: true })
        }
        const response = await spec.call(operation, input)
        const ok = response.status === "ok"
        const body = ok ? response.result : { status: response.status, diagnostics: response.diagnostics }
        const structured = ok && negotiated >= structuredSince && operation.output.type === "object"
        return reply(id, { content: [{ type: "text", text: JSON.stringify(body, null, 2) }],
          ...(structured ? { structuredContent: response.result } : {}), isError: !ok })
      }
      case "resources/list": {
        // Before the first build there is nothing published to offer; that is an empty list, not an error.
        let site: Publication | undefined
        try { site = await spec.publication() } catch (error) {
          if (error instanceof DocsError && error.code.startsWith("DOCS_REMOTE_"))
            return fail(id, -32603, "Resource publication verification failed.", error.diagnostic())
          throw error
        }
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
          const site = await spec.publication(pin?.[2])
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
          if (error instanceof DocsError && (pin && error.code === "DOCS_ARTIFACT_INTEGRITY" || error.code.startsWith("DOCS_REMOTE_")))
            return fail(id, -32603, "Resource publication verification failed.", { uri, ...error.diagnostic() })
          throw error
        }
      }
      default: return fail(id, -32601, `Method ${message.method} is not supported.`)
    }
  }
  return { handle, describe }
}

interface McpOptions { extensions?: boolean; advanced?: boolean; root: string; allow: readonly OperationEffect[]; allowProjectCode?: boolean }

export function createMcpServer(options: McpOptions, registry: readonly Operation<any, any, Host>[] = operations) {
  const reads = options.allow.includes("read")
  const writes = options.allow.includes("write")
  const enabled = options.advanced ? registry : operations.filter(operation => ["docs.context", "contracts.check"].includes(operation.id))
  const available = enabled.filter(operation => options.allow.includes(operation.effect) && (writes || !operation.changes.length)
    && (options.allowProjectCode !== false || operation.projectCode === "none"))
  const server = createProtocolServer({
    enabled, reads,
    available: () => available,
    openWorld: operation => operation.projectCode !== "none",
    instructions: () => [
      available.some(operation => operation.id === "docs.context") && "Use docs_context for applicable published knowledge and cited sources.",
      available.some(operation => operation.id === "contracts.check") && "Use contracts_check with changed=true to check local edits.",
      "Edit ordinary Markdown with your native file tools.",
      options.advanced && "Advanced operations are enabled. Inspect each tool's inputs and effects before use.",
    ].filter(Boolean).join(" "),
    call: (operation, input) => execute(options.root, { operation: operation.id, input }, options.allow, options.allowProjectCode, registry),
    async refuse(operation, input) {
      const name = toolName(operation.id)
      const restricted = options.allowProjectCode === false && operation.projectCode !== "none"
      const diagnostics = [{ code: restricted ? "DOCS_PROJECT_CODE_DENIED" : "DOCS_OPERATION_DENIED", severity: "error" as const,
        message: restricted ? `${name} requires permission to execute project code.` : `${name} requires ${options.allow.includes(operation.effect) ? "write" : operation.effect} permission.` }]
      if (operation.changes.length) await audit(options.root, { operation: operation.id, version: operation.version, effect: operation.effect,
        changes: operation.changes, request: digest(canonicalJson({ operation: operation.id, input })), status: "denied", diagnostics: diagnostics.map(item => item.code) })
      return diagnostics
    },
    async publication(inventoryRevision) {
      try {
        return await published(options.root, undefined, inventoryRevision)
      } catch (error) {
        if (error instanceof DocsError && error.code === "DOCS_BUILD_MISSING") return undefined
        throw error
      }
    },
  })
  return { handle: server.handle, tools: () => available.map(server.describe) }
}

/** The read operations a published site can answer from its own files. */
const remoteOperationIds = ["docs.search", "docs.read", "docs.context", "semantic.entity", "semantic.trace"] as const

/** docs.context over a site: a question, optionally asked from one of its pages. Installed packages need a local project. */
function remoteContext(operation: Operation): Operation {
  const variants = (operation.input.oneOf ?? []) as JsonSchema[]
  const questions = variants.filter(variant => variant.required?.includes("query") || variant.required?.includes("document"))
  return { ...operation, summary: "Resolve applicable knowledge from the published site for a question, optionally in the edition of one of its pages. Inspect a document identity for dimensions, available editions and resolution diagnostics.",
    reads: ["output"], input: { type: "object", additionalProperties: false, oneOf: questions,
      properties: Object.assign({}, ...questions.map(variant => variant.properties)) } }
}

export interface RemoteMcpOptions extends Omit<RemoteSiteOptions, "url"> {
  /** The URL the static site is served from, including its mount path. */
  url: string | URL
}

/**
 * A read-only MCP server over a deployed static site. It needs no project, build or project code: tools and resources
 * read the site's published manifest, search index, Markdown and semantic shards over HTTP(S), and every file is
 * verified against the site's artifact inventory. With `pin`, any other active publication is refused.
 */
export function createRemoteMcpServer(options: RemoteMcpOptions) {
  const site = openRemoteSite(options)
  const host: Host = { root: "", publication: site }
  const enabled = remoteOperationIds.map(id => {
    const operation = operations.find(item => item.id === id)!
    return id === "docs.context" ? remoteContext(operation) : operation
  })
  /** Tools the active publication can answer: search and context need its search index, semantic tools its semantic index. */
  async function available() {
    // The call itself checks the active publication; listing tools does not fetch the inventory again.
    const { manifest } = await site.latest()
    return enabled.filter(operation => operation.id === "docs.read" ? true
      : operation.id.startsWith("semantic.") ? manifest.semantic?.schemaVersion === 2 : !!manifest.search)
  }
  async function call(operation: Operation, input: unknown) {
    const run = () => executeOperation(enabled, { operation: operation.id, input }, { host, allow: ["read"], allowProjectCode: false, digest })
    const response = await run()
    // A redeploy between reading the inventory and a file fails the call once; the retry reads the new publication.
    return response.diagnostics.some(item => item.code === "DOCS_REMOTE_CHANGED") ? run() : response
  }
  const server = createProtocolServer({
    enabled, reads: true, available,
    openWorld: () => true,
    instructions: tools => [
      `Read-only documentation published at ${site.url}.`,
      tools.some(operation => operation.id === "docs.search") && "Use docs_search to find sections, then docs_read for a document, section or heading.",
      tools.some(operation => operation.id === "docs.context") && "Use docs_context for applicable knowledge with cited sources.",
      tools.some(operation => operation.id === "semantic.trace") && "Use semantic_entity and semantic_trace for facts and their sources.",
      "Every result is verified against the site's published inventory; inventoryRevision identifies it.",
    ].filter(Boolean).join(" "),
    call,
    async refuse(operation) {
      const index = operation.id.startsWith("semantic.") ? "semantic index" : "search index"
      return [{ code: operation.id.startsWith("semantic.") ? "DOCS_SEMANTIC_MISSING" : "DOCS_SEARCH_MISSING", severity: "error" as const,
        message: `${site.url} publishes no ${index}, so ${toolName(operation.id)} is unavailable.` }]
    },
    publication: inventoryRevision => site.open(inventoryRevision),
  })
  return {
    handle: server.handle,
    site,
    tools: async () => (await available()).map(server.describe),
    /** Open the active publication and check its mount path, so a wrong URL or pin fails before a client connects. */
    async ready() {
      const active = await site.active()
      const mount = new URL(site.url).pathname
      const warnings = active.basePath + "/" === mount ? [] : [`${site.url} is mounted at ${mount}, but the publication was built for ${active.basePath + "/"}. Its page links may not resolve.`]
      return { ...active, url: site.url, warnings }
    },
  }
}

/** Serve one server on stdio until the client closes stdin. Only protocol messages go to stdout. */
async function serveStdio(server: { handle(message: Message): Promise<Response | undefined> }) {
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

/** Serve on stdio until the client closes stdin. Only protocol messages go to stdout. */
export async function serveMcp(options: McpOptions) {
  if (options.extensions && !options.advanced) throw new DocsError("DOCS_OPERATION_INPUT", "Extension tools require advanced discovery.")
  const registry = await projectOperations(options.root, !!options.extensions, options.allowProjectCode !== false)
  await serveStdio(createMcpServer(options, registry))
}

/**
 * Serve a deployed static site as a read-only MCP server on stdio. The site is opened first, so an unreachable site,
 * a URL without a publication or a pin mismatch fails before the client connects. Logs go to stderr.
 */
export async function serveRemoteMcp(options: RemoteMcpOptions) {
  const server = createRemoteMcpServer(options)
  const ready = await server.ready()
  for (const warning of ready.warnings) process.stderr.write(`docs-sdk mcp: ${warning}\n`)
  process.stderr.write(`docs-sdk mcp: serving ${ready.url} (inventory ${ready.inventoryRevision}${server.site.pin ? ", pinned" : ""})\n`)
  await serveStdio(server)
}
