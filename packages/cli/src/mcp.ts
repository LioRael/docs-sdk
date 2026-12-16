import { readFileSync } from "node:fs"
import { createInterface } from "node:readline"
import type { Readable, Writable } from "node:stream"
import {
  canonicalJson,
  DocsError,
  executeOperation,
  type JsonSchema,
  type Operation,
  type OperationEffect,
} from "@docs-sdk-dev/core"
import type { DocumentationServerEvents } from "@docs-sdk-dev/core/events"
import { createProtocolServer, toolName, type Message } from "@docs-sdk-dev/node/internal/mcp"
export { protocolVersions, toolName } from "@docs-sdk-dev/node/internal/mcp"
import {
  audit,
  execute,
  operations,
  projectOperations,
  published,
  type Host,
} from "./operations.js"
import { digest } from "@docs-sdk-dev/node/internal/artifacts"
import { contextOperations } from "./operations-context.js"
import { getGuideTopic } from "./guide-topics.js"
import { openRemoteSite, type RemoteSiteOptions } from "./remote-site.js"

/**
 * Model Context Protocol adapter over the operation registry. It speaks the tools and resources subsets of MCP
 * (initialize, ping, tools/list, tools/call, resources/list, resources/read) as newline-delimited JSON-RPC on stdio.
 * Resources expose published Markdown editions and semantic subjects as read-only context. Tools are generated from operation contracts, so
 * MCP stays an adapter: every call goes through `executeOperation`, with the same schema and permission checks as the CLI.
 * A local server reads the project's build; a remote server reads a deployed static site through the same read operations.
 */

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string }
interface McpOptions {
  extensions?: boolean
  advanced?: boolean
  root: string
  allow: readonly OperationEffect[]
  allowProjectCode?: boolean
  events?: DocumentationServerEvents
}

export function createMcpServer(
  options: McpOptions,
  registry: readonly Operation<any, any, Host>[] = operations,
) {
  const { server, tools } = projectMcpServer(options, registry)
  return { handle: (message: Message) => server.handle(message), tools }
}

function projectMcpServer(options: McpOptions, registry: typeof operations, topic?: string) {
  const reads = options.allow.includes("read")
  const writes = options.allow.includes("write")
  const enabled = options.advanced
    ? registry
    : operations.filter((operation) => ["docs.context", "contracts.check"].includes(operation.id))
  const available = enabled.filter(
    (operation) =>
      options.allow.includes(operation.effect) &&
      (writes || !operation.changes.length) &&
      (options.allowProjectCode !== false || operation.projectCode === "none"),
  )
  const server = createProtocolServer(
    {
      enabled,
      reads,
      events: options.events,
      available: () => available,
      openWorld: (operation) => operation.projectCode !== "none",
      instructions: () =>
        [
          available.some((operation) => operation.id === "docs.context") &&
            (topic === "agent"
              ? "Read known pages in Markdown directly. Use docs_context only when you need discovery in a particular edition or a cited excerpt. Give the known context. If the excerpt answers the question, stop; if you need its complete section or heading, pass its citation unchanged to docs_read."
              : 'Use docs_context to find and read applicable published excerpts in one call. Pass the known context and use view="compact" for smaller cited results.'),
          available.some((operation) => operation.id === "contracts.check") &&
            "Use contracts_check with changed=true to check local edits.",
          "Edit ordinary Markdown with your native file tools.",
          topic
            ? `Selected operation topic: ${topic}. Only granted operations are available.`
            : options.advanced &&
              "Advanced operations are enabled. Inspect each tool's inputs and effects before use.",
        ]
          .filter(Boolean)
          .join(" "),
      call: (operation, input, signal) =>
        execute(
          options.root,
          { operation: operation.id, input },
          options.allow,
          options.allowProjectCode,
          registry,
          signal,
        ),
      async refuse(operation, input) {
        const name = toolName(operation.id)
        const restricted = options.allowProjectCode === false && operation.projectCode !== "none"
        const diagnostics = [
          {
            code: restricted ? "DOCS_PROJECT_CODE_DENIED" : "DOCS_OPERATION_DENIED",
            severity: "error" as const,
            message: restricted
              ? `${name} requires permission to execute project code.`
              : `${name} requires ${options.allow.includes(operation.effect) ? "write" : operation.effect} permission.`,
          },
        ]
        if (operation.changes.length)
          await audit(options.root, {
            operation: operation.id,
            version: operation.version,
            effect: operation.effect,
            changes: operation.changes,
            request: digest(canonicalJson({ operation: operation.id, input })),
            status: "denied",
            diagnostics: diagnostics.map((item) => item.code),
          })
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
    },
    version,
  )
  return { server, tools: () => available.map(server.describe) }
}

/** The read operations a published site can answer from its own files. */
const remoteOperationIds = [
  "docs.search",
  "docs.read",
  "docs.context",
  "semantic.entity",
  "semantic.trace",
] as const

/** docs.context over a site: a question, optionally asked from one of its pages. Installed packages need a local project. */
function remoteContext(operation: Operation): Operation {
  const variants = (operation.input.oneOf ?? []) as JsonSchema[]
  const questions = variants.filter(
    (variant) =>
      !variant.properties?.project &&
      (variant.required?.includes("query") || variant.required?.includes("document")),
  )
  return {
    ...operation,
    summary:
      "Resolve applicable knowledge from the published site for a question, optionally in the edition of one of its pages. Inspect a document identity for dimensions, available editions and resolution diagnostics.",
    reads: ["output"],
    input: {
      type: "object",
      additionalProperties: false,
      oneOf: questions,
      properties: Object.assign({}, ...questions.map((variant) => variant.properties)) as Record<
        string,
        JsonSchema
      >,
    },
  }
}

export interface RemoteMcpOptions extends Omit<RemoteSiteOptions, "url"> {
  /** The URL the static site is served from, including its mount path. */
  url: string | URL
  events?: DocumentationServerEvents
}

/**
 * A read-only MCP server over a deployed static site. It needs no project, build or project code: tools and resources
 * read the site's published manifest, search index, Markdown and semantic shards over HTTP(S), and every file is
 * verified against the site's artifact inventory. With `pin`, any other active publication is refused.
 */
export function createRemoteMcpServer(options: RemoteMcpOptions) {
  const { handle, ...remote } = remoteMcpServer(options)
  return { handle: (message: Message) => handle(message), ...remote }
}

function remoteMcpServer(options: RemoteMcpOptions) {
  const site = openRemoteSite(options)
  const host: Host = { root: "", publication: site }
  const enabled = remoteOperationIds.map((id) => {
    const operation = operations.find((item) => item.id === id)!
    return id === "docs.context" ? remoteContext(operation) : operation
  })
  /** Tools the active publication can answer: search and context need its search index, semantic tools its semantic index. */
  async function available() {
    // The call itself checks the active publication; listing tools does not fetch the inventory again.
    const { manifest } = await site.latest()
    return enabled.filter((operation) =>
      operation.id === "docs.read"
        ? true
        : operation.id.startsWith("semantic.")
          ? manifest.semantic?.schemaVersion === 2
          : !!manifest.search,
    )
  }
  async function call(operation: Operation, input: unknown) {
    const run = () =>
      executeOperation(
        enabled,
        { operation: operation.id, input },
        { host, allow: ["read"], allowProjectCode: false, digest },
      )
    const response = await run()
    // A redeploy between reading the inventory and a file fails the call once; the retry reads the new publication.
    return response.diagnostics.some((item) => item.code === "DOCS_REMOTE_CHANGED")
      ? run()
      : response
  }
  const server = createProtocolServer(
    {
      enabled,
      reads: true,
      events: options.events,
      available,
      openWorld: () => true,
      instructions: (tools) =>
        [
          `Read-only documentation published at ${site.url}.`,
          tools.some((operation) => operation.id === "docs.search") &&
            "Use docs_search for ranked discovery or docs_read when you know the document, section or heading.",
          tools.some((operation) => operation.id === "docs.context") &&
            'If plain Markdown is insufficient, use docs_context for a cited excerpt in the known context. Use view="compact" for a smaller result and stop when the excerpt answers the question.',
          tools.some((operation) => operation.id === "semantic.trace") &&
            "Use semantic_entity and semantic_trace for facts and their sources.",
          "Every result is verified against the site's published inventory; inventoryRevision identifies it.",
        ]
          .filter(Boolean)
          .join(" "),
      call,
      async refuse(operation) {
        const index = operation.id.startsWith("semantic.") ? "semantic index" : "search index"
        return [
          {
            code: operation.id.startsWith("semantic.")
              ? "DOCS_SEMANTIC_MISSING"
              : "DOCS_SEARCH_MISSING",
            severity: "error" as const,
            message: `${site.url} publishes no ${index}, so ${toolName(operation.id)} is unavailable.`,
          },
        ]
      },
      publication: (inventoryRevision) => site.open(inventoryRevision),
    },
    version,
  )
  return {
    handle: server.handle,
    site,
    tools: async () => (await available()).map(server.describe),
    /** Open the active publication and check its mount path, so a wrong URL or pin fails before a client connects. */
    async ready() {
      const active = await site.active()
      const mount = new URL(site.url).pathname
      const warnings =
        active.basePath + "/" === mount
          ? []
          : [
              `${site.url} is mounted at ${mount}, but the publication was built for ${active.basePath + "/"}. Its page links may not resolve.`,
            ]
      return { ...active, url: site.url, warnings }
    },
  }
}

type StdioResponse = import("@docs-sdk-dev/node/internal/mcp").McpResponse

/** Serve one server on stdio until the client closes stdin. Only protocol messages go to stdout. */
export async function serveStdio(
  server: { handle(message: Message, signal?: AbortSignal): Promise<StdioResponse | undefined> },
  input: Readable = process.stdin,
  output: Writable = process.stdout,
) {
  const lines = createInterface({ input, crlfDelay: Infinity })
  const pending = new Set<Promise<void>>()
  const requests = new Map<string | number, { controller: AbortController; cancellable: boolean }>()
  const send = (response: StdioResponse) => output.write(JSON.stringify(response) + "\n")
  for await (const line of lines) {
    if (!line.trim()) continue
    let message: Message
    try {
      message = JSON.parse(line) as Message
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error." } })
      continue
    }
    if (
      message?.jsonrpc === "2.0" &&
      message.method === "notifications/cancelled" &&
      !Object.hasOwn(message, "id")
    ) {
      const requested = message.params?.requestId
      if (typeof requested === "string" || typeof requested === "number") {
        const pending = requests.get(requested)
        if (pending?.cancellable) pending.controller.abort()
      }
      continue
    }
    const id = message?.id
    if (typeof id !== "string" && typeof id !== "number") continue
    if (requests.has(id)) continue
    const controller = new AbortController()
    requests.set(id, { controller, cancellable: message.method !== "initialize" })
    const task = (async () => {
      try {
        const response = await server.handle(message, controller.signal)
        if (response && !controller.signal.aborted) send(response)
      } catch (error) {
        if (controller.signal.aborted) return
        process.stderr.write(
          `docs-sdk mcp: ${error instanceof Error ? error.stack : String(error)}\n`,
        )
        send({ jsonrpc: "2.0", id, error: { code: -32603, message: "Internal error." } })
      } finally {
        requests.delete(id)
      }
    })()
    pending.add(task)
    void task.finally(() => pending.delete(task))
  }
  await Promise.all(pending)
}

/** Serve on stdio until the client closes stdin. Only protocol messages go to stdout. */
export async function serveMcp(options: McpOptions) {
  if (options.extensions && !options.advanced)
    throw new DocsError("DOCS_OPERATION_INPUT", "Extension tools require advanced discovery.")
  const registry = await projectOperations(
    options.root,
    !!options.extensions,
    options.allowProjectCode !== false,
  )
  const { server } = projectMcpServer(options, registry)
  await serveStdio(server)
}

/** The agent topic exposes two unambiguous read paths, not a second operation API. */
function focusedAgentOperation(operation: (typeof operations)[number]) {
  const properties = operation.input.properties!
  if (operation.id === "docs.context")
    return {
      ...operation,
      summary:
        "Find a cited excerpt. Pass the requested locale and framework in context; read known Markdown directly.",
      reads: ["output"] as const,
      input: {
        type: "object",
        required: ["query"],
        additionalProperties: false,
        properties: {
          query: properties.query!,
          context: {
            ...properties.context!,
            description:
              'Use the publication’s locale key; for Chinese Docs SDK guides pass {"locale":"zh-CN"}, even when the search terms are English.',
          },
          limit: {
            ...properties.limit!,
            description: "Default 1. Widen to 3 once if the hit is off.",
          },
        },
      } satisfies JsonSchema,
      run: (
        input: { query: string; context?: Record<string, string>; limit?: number },
        host: Host,
      ) =>
        contextOperations[0].run(
          { ...input, view: "compact", limit: input.limit ?? 1, suggestLocale: true },
          host,
        ),
    }
  if (operation.id === "docs.read")
    return {
      ...operation,
      summary: "Expand an incomplete excerpt using its citation. Do not change the citation.",
      input: {
        type: "object",
        required: ["citation"],
        additionalProperties: false,
        properties: { citation: properties.citation! },
      } satisfies JsonSchema,
    }
  return operation
}

/** Serve a focused, built-in operation set with the same permission gate as the full registry. */
export async function serveTopicMcp(options: McpOptions, topic: string) {
  const ids = new Set<string>(getGuideTopic(topic).operations)
  const selected = operations.filter(({ id }) => ids.has(id))
  const registry = topic === "agent" ? selected.map(focusedAgentOperation) : selected
  const { server } = projectMcpServer({ ...options, advanced: true }, registry, topic)
  await serveStdio(server)
}

/**
 * Serve a deployed static site as a read-only MCP server on stdio. The site is opened first, so an unreachable site,
 * a URL without a publication or a pin mismatch fails before the client connects. Logs go to stderr.
 */
export async function serveRemoteMcp(options: RemoteMcpOptions) {
  const server = remoteMcpServer(options)
  const ready = await server.ready()
  for (const warning of ready.warnings) process.stderr.write(`docs-sdk mcp: ${warning}\n`)
  process.stderr.write(
    `docs-sdk mcp: serving ${ready.url} (inventory ${ready.inventoryRevision}${server.site.pin ? ", pinned" : ""})\n`,
  )
  await serveStdio(server)
}
