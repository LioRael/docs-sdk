import {
  DocsError,
  documentEntityId,
  editionLabel,
  variantId,
  type Identity,
  type Operation,
  type OperationResponse,
} from "@docs-sdk-dev/core"
import { type Manifest } from "@docs-sdk-dev/reader"
import type { DocumentationServerEvents } from "@docs-sdk-dev/core/events"
import { createSemanticLoader } from "@docs-sdk-dev/reader"
import { digest } from "./digest.js"

/** Newest first. A client requesting one of these gets it back; any other request gets the newest. */
export const protocolVersions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const
/** Structured tool output (outputSchema, structuredContent) exists from this protocol version on. */
const structuredSince = "2025-06-18"

type Id = string | number
export type Message = {
  jsonrpc?: string
  id?: Id | null
  method?: string
  params?: Record<string, unknown>
}
export type McpResponse = { jsonrpc: "2.0"; id: Id | null } & (
  { result: unknown } | { error: { code: number; message: string; data?: unknown } }
)
type Publication = {
  manifest: Manifest
  readText(path: string): Promise<string>
  semanticSubjects?(): string[]
}

export const toolName = (operation: string) => operation.replaceAll(".", "_")

const resourceUri = (document: Manifest["documents"][number]) => `docs://site/${document.markdown}`
const subjectUri = (subject: string) => "docs://semantic/" + encodeURIComponent(subject)
function resource(document: Manifest["documents"][number]) {
  const edition = editionLabel(document.identity.dimensions)
  return {
    uri: resourceUri(document),
    name: variantId(documentEntityId(document.identity), document.identity.dimensions),
    title: edition ? `${document.title} (${edition})` : document.title,
    mimeType: "text/markdown",
    ...(document.description ? { description: document.description } : {}),
  }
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
  events?: DocumentationServerEvents
  instructions(available: readonly Operation[]): string
  openWorld(operation: Operation): boolean
  call(operation: Operation, input: unknown, signal?: AbortSignal): Promise<OperationResponse>
  /** Explain why a known tool is not offered, as a tool error. */
  refuse(
    operation: Operation,
    input: unknown,
  ): Promise<{ code: string; severity: "error"; message: string }[]>
  /** The publication behind resources: the active one, or the one with this inventory SHA-256. Undefined before the first build. */
  publication(inventoryRevision?: string, resourceUri?: string): Promise<Publication | undefined>
}

export function createProtocolServer(
  spec: ServerSpec,
  serverVersion: string,
  protocolVersion?: string,
) {
  let negotiated: string =
    protocolVersions.find((version) => version === protocolVersion) ?? protocolVersions[0]
  const reply = (id: Id | null, result: unknown): McpResponse => ({ jsonrpc: "2.0", id, result })
  const fail = (id: Id | null, code: number, message: string, data?: unknown): McpResponse => ({
    jsonrpc: "2.0",
    id,
    error: { code, message, ...(data === undefined ? {} : { data }) },
  })
  const events = spec.events?.visibility === "public" ? spec.events : undefined
  const describe = (operation: Operation) =>
    tool(operation, negotiated >= structuredSince, spec.openWorld(operation))

  /** Handle one parsed message. Notifications return undefined; requests return exactly one response. */
  async function handle(message: Message, signal?: AbortSignal): Promise<McpResponse | undefined> {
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
        negotiated = (protocolVersions as readonly string[]).includes(requested)
          ? requested
          : protocolVersions[0]
        return reply(id, {
          protocolVersion: negotiated,
          capabilities: {
            tools: { listChanged: false },
            ...(spec.reads && { resources: { listChanged: false, subscribe: false } }),
          },
          serverInfo: { name: "docs-sdk", title: "Docs SDK", version: serverVersion },
          instructions: spec.instructions(await spec.available()),
        })
      }
      case "ping":
        return reply(id, {})
      case "tools/list":
        return reply(id, { tools: (await spec.available()).map(describe) })
      case "tools/call": {
        if (
          params.arguments !== undefined &&
          (!params.arguments ||
            typeof params.arguments !== "object" ||
            Array.isArray(params.arguments))
        )
          return fail(id, -32602, "Tool arguments must be an object.")
        const name = String(params.name ?? "")
        const operation = spec.enabled.find((item) => toolName(item.id) === name)
        if (!operation) return fail(id, -32602, `Unknown tool ${name}.`)
        const input = params.arguments ?? {}
        const available = await spec.available()
        signal?.throwIfAborted()
        if (!available.includes(operation)) {
          const diagnostics = await spec.refuse(operation, input)
          return reply(id, {
            content: [
              { type: "text", text: JSON.stringify({ status: "denied", diagnostics }, null, 2) },
            ],
            isError: true,
          })
        }
        const response = await spec.call(operation, input, signal)
        const ok = response.status === "ok"
        if (events && ok && response.result && typeof response.result === "object") {
          const result = response.result as { buildRevision?: string; results?: unknown[] }
          if (
            (operation.id === "docs.context" || operation.id === "docs.search") &&
            typeof result.buildRevision === "string" &&
            result.results?.length
          )
            void events.channel.emit("agent.retrieved", { revision: result.buildRevision }, events)
          if (operation.id === "docs.read" && typeof result.buildRevision === "string") {
            // Success proves the exact requested edition exists in this publication.
            const { identity, section } = input as { identity?: Identity; section?: string }
            if (identity && typeof identity.id === "string" && typeof identity.scope === "string")
              void events.channel.emit(
                "agent.read",
                {
                  subject: {
                    document: documentEntityId(identity),
                    ...(section && { section }),
                    ...(identity.dimensions && { context: identity.dimensions }),
                    revision: result.buildRevision,
                  },
                },
                events,
              )
          }
        }
        const body = ok
          ? response.result
          : { status: response.status, diagnostics: response.diagnostics }
        const structured = ok && negotiated >= structuredSince && operation.output.type === "object"
        return reply(id, {
          content: [{ type: "text", text: JSON.stringify(body, null, 2) }],
          ...(structured ? { structuredContent: response.result } : {}),
          isError: !ok,
        })
      }
      case "resources/list": {
        // Before the first build there is nothing published to offer; that is an empty list, not an error.
        let site: Publication | undefined
        try {
          site = await spec.publication()
        } catch (error) {
          if (error instanceof DocsError && error.code.startsWith("DOCS_REMOTE_"))
            return fail(id, -32603, "Resource publication verification failed.", error.diagnostic())
          throw error
        }
        const documents = site ? site.manifest.documents : []
        const pointer = site?.manifest.semantic
        const version = site && digest(site.manifest.buildRevision)
        const size = 100
        let start = 0
        if (params.cursor !== undefined) {
          const match =
            typeof params.cursor === "string" &&
            /^([0-9a-f]{64}):([1-9][0-9]{0,14})$/.exec(params.cursor)
          if (!match || match[1] !== version)
            return fail(id, -32602, "Invalid or stale resource cursor. Restart the listing.")
          start = Number(match[2])
        }
        const end = start + size
        // A full page of documents followed by another document proves there is a next page.
        const subjects =
          end < documents.length
            ? []
            : (
                site?.semanticSubjects?.() ??
                (pointer?.schemaVersion === 2 ? Object.keys(pointer.shards) : [])
              ).sort()
        const count = documents.length + subjects.length
        if (params.cursor !== undefined && start >= count)
          return fail(id, -32602, "Invalid or stale resource cursor. Restart the listing.")
        const resources = [
          ...documents.slice(start, end).map(resource),
          ...subjects
            .slice(Math.max(0, start - documents.length), Math.max(0, end - documents.length))
            .map((subject) => ({
              uri: subjectUri(subject),
              name: subject,
              title: subject,
              mimeType: "application/json",
            })),
        ]
        return reply(id, { resources, ...(end < count && { nextCursor: version + ":" + end }) })
      }
      case "resources/read": {
        const uri = String(params.uri ?? "")
        const pin = /^(.+)\?inventoryRevision=([a-f0-9]{64})$/.exec(uri)
        const resource = pin?.[1] ?? uri
        try {
          const site = await spec.publication(pin?.[2], resource)
          // Resolve only recorded resource URIs, including for pinned reads.
          const pointer = site?.manifest.semantic
          if (site && pointer?.schemaVersion === 2 && resource.startsWith("docs://semantic/")) {
            const subject = Object.keys(pointer.shards).find((key) => subjectUri(key) === resource)
            if (subject !== undefined) {
              const reader = createSemanticLoader(pointer, site.readText, { digest })
              const graph = await reader.subject(subject)
              return reply(id, {
                contents: [
                  {
                    uri,
                    mimeType: "application/json",
                    text: JSON.stringify({ subject, revision: reader.revision, ...graph }),
                  },
                ],
              })
            }
          }
          const document = site?.manifest.documents.find((item) => resourceUri(item) === resource)
          if (!site || !document) return fail(id, -32002, `Resource not found: ${uri}`, { uri })
          const text = await site.readText(document.markdown)
          if (events)
            void events.channel.emit(
              "agent.read",
              {
                subject: {
                  document: documentEntityId(document.identity),
                  context: document.identity.dimensions,
                  revision: site.manifest.buildRevision,
                },
              },
              events,
            )
          return reply(id, { contents: [{ uri, mimeType: "text/markdown", text }] })
        } catch (error) {
          if (
            error instanceof DocsError &&
            ((pin && error.code === "DOCS_ARTIFACT_INTEGRITY") ||
              error.code.startsWith("DOCS_REMOTE_"))
          )
            return fail(id, -32603, "Resource publication verification failed.", {
              uri,
              ...error.diagnostic(),
            })
          throw error
        }
      }
      default:
        return fail(id, -32601, `Method ${message.method} is not supported.`)
    }
  }
  return { handle, describe }
}
