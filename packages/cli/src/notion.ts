import { boundedBytes, readHttpResponse } from "@docs-sdk-dev/node/internal/source-http-response"
import { createHash } from "node:crypto"
import { canonicalJson, DocsError, type ProjectionLoss } from "@docs-sdk-dev/core"
import type { SourceInstance, SourceRecord } from "@docs-sdk-dev/core/authoring"
import type { Inline, LiteralBlock } from "@docs-sdk-dev/core/content"

/** The connection stays in the producer. Its transport can record or replay the pinned API. */
type JsonObject = Record<string, unknown>
type ConnectionOptions = { token: string | (() => string | undefined); fetch?: typeof fetch }
type Connection = ReturnType<typeof connect>
type Root = { page: string; dataSource?: never } | { dataSource: string; page?: never }
export interface NotionPolicy {
  audience: string
  /** Change whenever publication grants or field mappings change. */
  revision: string
  page?(page: Readonly<JsonObject>): boolean
  block?(block: Readonly<JsonObject>): boolean
  /** Only these exact HTTPS origins can supply static attachments. */
  assetOrigins?: readonly string[]
  /** Return an authenticated HTTPS or root-relative server path for a private attachment. */
  assetProxy?(item: { page: string; block: string }): string | undefined
}
type Settings = {
  sourceId?: string
  root: Root
  policy?: NotionPolicy
  properties?: Readonly<Record<string, string>>
  documentId?(page: Readonly<JsonObject>): string
  slug?(page: Readonly<JsonObject>): string
  signal?: AbortSignal
}
export type NotionOptions = Settings &
  (
    | { connection: Connection; token?: never }
    | { token: ConnectionOptions["token"]; connection?: never }
  )
type Data = Record<string, unknown> & {
  pageId: string
  positions: { block: string; position: number[] }[]
  diagnostics: { block: string; message: string }[]
}
type SnapshotPage = {
  id: string
  slug?: string
  title: string
  data: Data
  blocks: LiteralBlock[]
  assets: { path: string; base64: string }[]
}
export interface NotionSnapshot {
  version: 1
  sourceId: string
  audience: string
  policyRevision: string
  root: Root
  revision: string
  pages: SnapshotPage[]
}
const hash = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex")
const object = (value: unknown): JsonObject =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as JsonObject) : {}
function fail(message: string, source: string): never {
  throw new DocsError("DOCS_NOTION_SOURCE", message, { source })
}
function id(value: unknown, source: string) {
  if (
    typeof value !== "string" ||
    !/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(value)
  )
    fail("Expected a Notion page, data source or block ID.", source)
  return value.replaceAll("-", "").toLowerCase()
}
class Denied extends Error {}
class Revoked extends Error {}
function connect(options: ConnectionOptions) {
  const transport = options.fetch ?? fetch
  return {
    transport,
    async request(path: string, signal?: AbortSignal, body?: JsonObject): Promise<JsonObject> {
      const token = typeof options.token === "string" ? options.token : options.token()
      if (!token) fail("A server-side Notion token is required.", path)
      const response = await readHttpResponse(
        () =>
          transport("https://api.notion.com/v1/" + path, {
            method: body ? "POST" : "GET",
            redirect: "error",
            signal,
            headers: {
              Authorization: "Bearer " + token,
              "Notion-Version": "2025-09-03",
              ...(body && { "Content-Type": "application/json" }),
            },
            ...(body && { body: JSON.stringify(body) }),
          }),
        signal,
      )
      if (!response.ok) await response.body?.cancel()
      if (response.status === 401) throw new Revoked(path)
      if ([403, 404].includes(response.status)) throw new Denied(path)
      if (!response.ok)
        fail("Notion returned HTTP " + response.status + ". The scan was discarded.", path)
      if (!response.body) fail("Expected a Notion JSON response.", path)
      const bytes = await boundedBytes(
        response,
        16 * 1024 * 1024,
        () =>
          new DocsError("DOCS_NOTION_SOURCE", "Notion response exceeds 16 MiB.", { source: path }),
        signal,
      )
      let payload: unknown
      try {
        payload = JSON.parse(bytes.toString("utf8"))
      } catch {
        fail("Expected a Notion JSON response.", path)
      }
      if (!payload || typeof payload !== "object" || Array.isArray(payload))
        fail("Expected a Notion object.", path)
      return payload as JsonObject
    },
  }
}
function safeUrl(value: unknown) {
  if (typeof value !== "string" || /[\\\s]/.test(value)) return
  if (value.startsWith("/") && !value.startsWith("//")) return value
  const url = URL.parse(value)
  if (url?.protocol === "https:" && !url.username && !url.password) return url.href
}
const extensions: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "audio/mpeg": "mp3",
  "video/mp4": "mp4",
  "application/pdf": "pdf",
}
async function attachment(response: Response, source: string, signal: AbortSignal) {
  const ext = extensions[response.headers.get("content-type")?.split(";")[0] ?? ""]
  if (!response.ok || !ext || !response.body)
    fail("Attachment must be readable and have a supported media type.", source)
  const bytes = await boundedBytes(
    response,
    32 * 1024 * 1024,
    () => new DocsError("DOCS_NOTION_SOURCE", "Attachment exceeds 32 MiB.", { source }),
    signal,
  )
  return { path: "notion-media/" + hash(bytes) + "." + ext, base64: bytes.toString("base64") }
}

type Block = { id: string; type: string; fields: JsonObject; position: number[] }
type CapturedPage = { raw: JsonObject; blocks: Block[] }
async function scan(options: NotionOptions): Promise<NotionSnapshot> {
  const timeout = AbortSignal.timeout(120_000)
  const signal = options.signal ? AbortSignal.any([timeout, options.signal]) : timeout
  signal.throwIfAborted()
  let aborted!: () => void
  const stopped = new Promise<never>((_, reject) => {
    aborted = () => reject(signal.reason)
    signal.addEventListener("abort", aborted, { once: true })
  })
  try {
    return await Promise.race([captureNotion(options, signal), stopped])
  } finally {
    signal.removeEventListener("abort", aborted)
  }
}
async function captureNotion(options: NotionOptions, signal: AbortSignal): Promise<NotionSnapshot> {
  const root = object(options.root),
    pageRoot = Object.hasOwn(root, "page")
  if (Object.hasOwn(root, "database"))
    fail(
      "Use root.dataSource with one concrete data source ID from the Notion database.",
      "root.database",
    )
  if (Object.keys(root).length !== 1 || !(pageRoot || Object.hasOwn(root, "dataSource")))
    fail("Select exactly one of root.page or root.dataSource.", "root")
  if ("connection" in options === "token" in options)
    fail("Provide either token or connection.", "connection")
  const connection = options.connection ?? connect({ token: options.token! })
  const rootId = id(pageRoot ? root.page : root.dataSource, "root")
  const policy = options.policy ?? { audience: "integration", revision: "1" }
  if (!policy.audience || !policy.revision)
    fail("Declare the publication audience and policy revision.", "policy")

  const captured = new Map<string, CapturedPage>(),
    visited = new Set<string>()
  const pending: (string | JsonObject)[] = []
  let requests = 0
  async function request(path: string, body?: JsonObject) {
    if (++requests > 10_000) fail("Exceeded the scan request budget.", path)
    signal.throwIfAborted()
    const result = await connection.request(path, signal, body)
    signal.throwIfAborted()
    return result
  }
  async function list(path: string, post = false) {
    const rows: JsonObject[] = [],
      cursors = new Set<string>()
    let cursor: string | undefined
    for (;;) {
      const result = post
        ? await request(path, { page_size: 100, ...(cursor && { start_cursor: cursor }) })
        : await request(
            path + "?page_size=100" + (cursor ? "&start_cursor=" + encodeURIComponent(cursor) : ""),
          )
      if (
        result.object !== "list" ||
        !Array.isArray(result.results) ||
        typeof result.has_more !== "boolean"
      )
        fail("Invalid paginated result.", path)
      for (const row of result.results) rows.push(object(row))
      if (!result.has_more) return rows
      if (
        typeof result.next_cursor !== "string" ||
        !result.next_cursor ||
        cursors.has(result.next_cursor)
      )
        fail("Missing or repeated pagination cursor.", path)
      cursor = result.next_cursor
      cursors.add(cursor)
    }
  }
  try {
    if (pageRoot) pending.push(rootId)
    else
      try {
        pending.push(...(await list("data_sources/" + rootId + "/query", true)))
      } catch (error) {
        if (!(error instanceof Denied)) throw error
      }
    for (let i = 0; i < pending.length; i++) {
      const item = pending[i]!,
        pageId = id(typeof item === "string" ? item : item.id, "page")
      if (visited.has(pageId)) continue
      visited.add(pageId)
      try {
        const page = typeof item === "string" ? await request("pages/" + pageId) : item
        if (page.object !== "page" || id(page.id, pageId) !== pageId)
          fail("Expected the requested page.", pageId)
        if (page.in_trash || page.archived || (policy.page && !policy.page(page))) continue
        // Page endpoints truncate long relation values. Retrieve the rest using the property ID
        // as returned by Notion (already URL-encoded) before committing a complete scan.
        const props = object(page.properties)
        for (const name of Object.values(options.properties ?? {})) {
          const field = object(props[name])
          if (field.type !== "relation" || field.has_more !== true) continue
          if (typeof field.id !== "string" || !/^(?:[a-zA-Z0-9_~-]|%[0-9a-f]{2})+$/i.test(field.id))
            fail("Invalid Notion property ID.", pageId)
          const items = await list("pages/" + pageId + "/properties/" + field.id)
          props[name] = {
            ...field,
            has_more: false,
            relation: items.map((item) => {
              if (item.object !== "property_item" || item.type !== "relation")
                fail("Invalid relation property item.", pageId)
              return { id: id(object(item.relation).id, pageId) }
            }),
          }
        }
        const blocks: Block[] = [],
          seen = new Set<string>(),
          children: string[] = []
        async function childrenOf(parent: string, position: number[]) {
          if (position.length > 64) fail("Exceeded nested block depth.", parent)
          const rows = await list("blocks/" + parent + "/children")
          for (const [index, raw] of rows.entries()) {
            const blockId = id(raw.id, parent),
              type = raw.type
            if (raw.object !== "block" || typeof type !== "string" || seen.has(blockId))
              fail("Invalid or repeated block.", blockId)
            seen.add(blockId)
            if (raw.archived || raw.in_trash || (policy.block && !policy.block(raw))) continue
            const path = [...position, index],
              fields = object(raw[type])
            blocks.push({ id: blockId, type, fields, position: path })
            if (type === "child_page") children.push(blockId)
            else if (raw.has_children) await childrenOf(blockId, path)
          }
        }
        await childrenOf(pageId, [])
        captured.set(pageId, { raw: page, blocks })
        if (pageRoot) pending.push(...children)
      } catch (error) {
        if (!(error instanceof Denied)) throw error
      }
    }
  } catch (error) {
    if (!(error instanceof Revoked)) throw error
    captured.clear()
  }
  const pages: SnapshotPage[] = []
  const ids = new Set<string>()
  for (const [pageId, { raw, blocks }] of captured) {
    signal.throwIfAborted()
    const documentId = options.documentId?.(raw) ?? pageId
    if (!/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(documentId) || ids.has(documentId))
      fail("Invalid or duplicate mapped document ID.", pageId)
    ids.add(documentId)
    const properties = object(raw.properties)
    const data: Data = { pageId, positions: [], diagnostics: [] }
    const assets: SnapshotPage["assets"] = [],
      content: LiteralBlock[] = [],
      mentions = new Set<string>()
    function visibleRef(target: unknown) {
      const targetId = id(target, pageId)
      if (!captured.has(targetId)) return
      mentions.add(targetId)
      return targetId
    }
    function rich(spans: unknown): Inline[] {
      if (!Array.isArray(spans)) return []
      return spans.flatMap((value): Inline[] => {
        const span = object(value)
        const mentioned = span.type === "mention" ? object(object(span.mention).page).id : undefined
        if (span.type === "mention" && (!mentioned || !visibleRef(mentioned)))
          return [{ type: "text", value: "[reference]" }]
        const href = safeUrl(span.href),
          label = typeof span.plain_text === "string" ? span.plain_text : ""
        let node: Inline = { type: object(span.annotations).code ? "code" : "text", value: label }
        for (const [mark, type] of [
          ["bold", "strong"],
          ["italic", "emphasis"],
          ["strikethrough", "strikethrough"],
        ] as const)
          if (object(span.annotations)[mark]) node = { type, children: [node] }
        if (mentioned)
          node = {
            type: "link",
            url: "https://www.notion.so/" + id(mentioned, pageId),
            children: [node],
          }
        else if (href) {
          // A pasted Notion URL is subject to the same membership check as a native mention.
          const upstream = URL.parse(href)
          if (upstream && /(^|\.)(notion\.so|notion\.site|notion\.com)$/.test(upstream.hostname)) {
            const target = upstream.pathname.match(/[a-f0-9]{32}$/i)?.[0]
            if (!target || !visibleRef(target)) return [{ type: "text", value: "[reference]" }]
          }
          node = { type: "link", url: href, children: [node] }
        }
        return [node]
      })
    }
    // All exported strings, including titles and mapped rich-text properties, pass the reference filter.
    function display(value: unknown) {
      function text(node: Inline): string {
        return "children" in node
          ? node.children.map(text).join("")
          : "value" in node
            ? node.value
            : ""
      }
      return rich(value).map(text).join("")
    }
    const titleProperty = Object.values(properties)
      .map(object)
      .find((p) => p.type === "title")
    const title = display(titleProperty?.title) || documentId
    for (const [key, name] of Object.entries(options.properties ?? {})) {
      if (
        Object.hasOwn(data, key) ||
        ["__proto__", "constructor", "prototype", "mentions"].includes(key)
      )
        fail("Reserved property mapping.", key)
      const field = object(properties[name]),
        type = String(field.type),
        value = field[type]
      if (type === "status" || type === "select") data[key] = object(value).name ?? null
      else if (type === "date") data[key] = object(value).start ?? null
      else if (type === "title" || type === "rich_text") data[key] = display(value)
      else if (type === "relation" && Array.isArray(value))
        data[key] = value.flatMap((row) => visibleRef(object(row).id) ?? [])
      else if (["number", "checkbox"].includes(type)) data[key] = value
      else if (value !== undefined)
        data.diagnostics.push({ block: pageId, message: "Unsupported property " + name })
    }
    // The scan visits each parent before its children in source order.
    const containers: LiteralBlock[][] = [content]
    for (const block of blocks) {
      signal.throwIfAborted()
      const { type, fields } = block
      const depth = block.position.length
      const output = containers[depth - 1]!
      containers[depth] = output
      if (type === "child_page" && !captured.has(block.id)) continue
      data.positions.push({ block: block.id, position: block.position })
      const children = rich(fields.rich_text)
      if (type === "paragraph") output.push({ type: "paragraph", children })
      else if (/^heading_[123]$/.test(type))
        output.push({ type: "heading", depth: Number(type.slice(-1)) as 1 | 2 | 3, children })
      else if (["numbered_list_item", "bulleted_list_item", "to_do"].includes(type)) {
        const ordered = type === "numbered_list_item",
          item = {
            ...(type === "to_do" && { checked: fields.checked === true }),
            blocks: [{ type: "paragraph" as const, children }],
          }
        containers[depth] = item.blocks
        const previous = output.at(-1)
        if (previous?.type === "list" && previous.ordered === ordered) previous.items.push(item)
        else output.push({ type: "list", ordered, items: [item] })
      } else if (type === "quote") {
        const quote: Extract<LiteralBlock, { type: "blockquote" }> = {
          type: "blockquote",
          blocks: [{ type: "paragraph", children }],
        }
        output.push(quote)
        containers[depth] = quote.blocks
      } else if (type === "code")
        output.push({
          type: "codeBlock",
          value: display(fields.rich_text),
          language: String(fields.language ?? "text"),
        })
      else if (type === "child_page") {
        mentions.add(block.id)
        output.push({
          type: "paragraph",
          children: [
            {
              type: "link",
              url: "https://www.notion.so/" + block.id,
              children: [{ type: "text", value: String(fields.title ?? "Page") }],
            },
          ],
        })
      } else if (["image", "audio", "video", "file", "pdf"].includes(type)) {
        const caption = display(fields.caption) || type
        let url = policy.assetProxy?.({ page: pageId, block: block.id })
        if (url && !safeUrl(url)) fail("Invalid authenticated attachment proxy URL.", block.id)
        if (!url) {
          const candidate = safeUrl(object(fields[String(fields.type)]).url),
            remote = candidate && URL.parse(candidate)
          if (remote && policy.assetOrigins?.includes(remote.origin)) {
            const asset = await attachment(
              await readHttpResponse(
                () =>
                  connection.transport(remote, { redirect: "error", signal, credentials: "omit" }),
                signal,
              ),
              block.id,
              signal,
            )
            assets.push(asset)
            url = "/" + asset.path
          }
        }
        const player = type === "video" || type === "audio"
        const fallbackLosses = (message: string): ProjectionLoss[] =>
          (["web", "markdown"] as const).map((target) => ({
            target,
            kind: player ? "media-player" : "custom-block",
            severity: url && target === "markdown" ? "info" : "warning",
            source: "notion/" + pageId + "/" + block.id,
            message,
          }))
        if (!url) {
          const message = "Attachment excluded by publication policy."
          data.diagnostics.push({ block: block.id, message })
          output.push({
            type: "paragraph",
            children: [{ type: "text", value: caption }],
            losses: fallbackLosses(message),
          })
        } else if (player && output !== content) {
          // Nested lists and quotes admit structured blocks. Preserve the asset and its
          // reading position with a link, including the reason the player was reduced.
          output.push({
            type: "paragraph",
            children: [{ type: "link", url, children: [{ type: "text", value: caption }] }],
            losses: fallbackLosses(
              "Nested Notion " + type + " retained as a link in its source position.",
            ),
          })
        } else if (type === "video" || type === "audio")
          output.push({ type: "media", kind: type, url, title: caption })
        else
          output.push({
            type: "paragraph",
            children: [
              type === "image"
                ? { type: "image", url, alt: caption }
                : { type: "link", url, children: [{ type: "text", value: caption }] },
            ],
          })
      } else {
        data.diagnostics.push({ block: block.id, message: "Unsupported Notion block " + type })
        output.push({
          type: "paragraph",
          children: children.length ? children : [{ type: "text", value: "[Notion " + type + "]" }],
          losses: (["web", "markdown"] as const).map((target) => ({
            target,
            kind: "custom-block",
            severity: "warning",
            source: "notion/" + pageId + "/" + block.id,
            message: "Retained readable fallback for Notion " + type + ".",
          })),
        })
      }
    }
    data.mentions = [...mentions]
    const slug = options.slug?.(raw)
    pages.push({ id: documentId, ...(slug && { slug }), title, data, blocks: content, assets })
  }
  const metadata = {
    version: 1 as const,
    sourceId: sourceIdentity(options),
    root: pageRoot ? { page: rootId } : { dataSource: rootId },
    audience: policy.audience,
    policyRevision: policy.revision,
    pages,
  }
  signal.throwIfAborted()
  return { ...metadata, revision: hash(canonicalJson(metadata)) }
}

function records(snapshot: NotionSnapshot, scope: string): SourceRecord<Data>[] {
  return snapshot.pages.map((page) => {
    const file = "notion/" + scope + "/" + page.data.pageId + ".doc.json"
    const revision = hash(canonicalJson(page))
    return {
      id: page.id,
      title: page.title,
      data: page.data,
      source: file,
      assets: page.assets.map((asset) => ({
        path: asset.path,
        bytes: Buffer.from(asset.base64, "base64"),
      })),
      document: {
        id: page.id,
        slug: page.slug,
        title: page.title,
        file,
        scope,
        sourceRevision: revision,
        references: [{ object: "cms:" + scope + "/" + page.id }],
        content: { schemaVersion: 1, blocks: page.blocks },
      },
      entities: [
        {
          id: "cms:" + scope + "/" + page.id,
          type: "cms",
          data: page.data,
          provenance: [{ source: file, revision }],
        },
      ],
    }
  })
}
function sourceIdentity(options: Settings) {
  if (options.sourceId) {
    if (!/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(options.sourceId))
      fail("Use a portable source ID.", "sourceId")
    return options.sourceId
  }
  const root = object(options.root),
    kind = Object.hasOwn(root, "page") ? "page" : "dataSource"
  return (
    "notion-" +
    kind.toLowerCase() +
    "-" +
    String(root[kind]).replaceAll("-", "").toLowerCase() +
    "-" +
    hash(
      canonicalJson([options.policy?.audience ?? "integration", options.properties ?? {}]),
    ).slice(0, 12)
  )
}
function live(options: NotionOptions): SourceInstance<Data> {
  return Object.assign(
    async ({ scope, signal }: { scope: string; signal?: AbortSignal }) => {
      const effective =
        signal && options.signal
          ? AbortSignal.any([signal, options.signal])
          : (signal ?? options.signal)
      return records(await scan({ ...options, signal: effective }), scope)
    },
    {
      sourceId: sourceIdentity(options),
    },
  )
}
/** Offline input is explicitly pinned to the audience and exact captured bytes. */
function pinned(
  snapshot: NotionSnapshot,
  pin: { revision: string; audience: string; policyRevision: string },
): SourceInstance<Data> {
  const copy = structuredClone(snapshot)
  const { revision, ...metadata } = copy
  if (
    copy.version !== 1 ||
    pin.revision !== revision ||
    hash(canonicalJson(metadata)) !== revision ||
    pin.audience !== copy.audience ||
    pin.policyRevision !== copy.policyRevision
  )
    fail("Snapshot revision or publication grant mismatch.", "notion.pin")
  return Object.assign(({ scope }: { scope: string }) => records(structuredClone(copy), scope), {
    sourceId: copy.sourceId,
  })
}
export const notion = Object.assign(live, { connect, scan, pinned })
