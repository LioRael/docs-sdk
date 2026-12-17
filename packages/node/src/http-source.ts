import { boundedBytes, readHttpResponse } from "./source-http-response.js"
import { createHash, randomUUID } from "node:crypto"
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { DocsError } from "@docs-sdk-dev/core"

type Pagination = { items: string; next: string; parameter: string }
type CmsRequest =
  | { kind: "notion"; version: string }
  | { kind: "sanity"; groq: string }
  | { kind: "contentful"; contentType: string; locale?: string }
type HttpSource = {
  kind: "http-json"
  url: string
  bearerEnv?: string
  timeoutMs?: number
  pagination?: Pagination
  request?: CmsRequest
}
type Pin = {
  schemaVersion: 1
  kind: "http-json"
  source: string
  url: string
  sha256: string
  notionVersion?: string
  pagination?: Pagination
  pages?: string[]
}
const limit = 16 * 1024 * 1024
const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
/** Parsed JSON that can carry named fields; a truthy primitive has no own fields to read. */
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null
const invalid = (source: string, message: string) =>
  new DocsError("DOCS_HTTP_SOURCE", message, { source })

function endpoint(name: string, spec: HttpSource) {
  let url: URL
  try {
    url = new URL(spec.url)
  } catch {
    throw invalid(name, "Expected an absolute HTTP JSON endpoint.")
  }
  if (
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    ) ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  )
    throw invalid(name, "Use HTTPS or loopback HTTP with a credential-free endpoint path.")
  if (spec.bearerEnv !== undefined && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(spec.bearerEnv))
    throw invalid(name, "Expected a bearer token environment variable name.")
  if (
    spec.timeoutMs !== undefined &&
    (!Number.isSafeInteger(spec.timeoutMs) || spec.timeoutMs <= 0 || spec.timeoutMs > 120_000)
  )
    throw invalid(name, "Expected timeoutMs between 1 and 120000.")
  if (
    spec.pagination !== undefined &&
    (!spec.pagination ||
      ![spec.pagination.items, spec.pagination.next, spec.pagination.parameter].every(
        (field) => typeof field === "string" && /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(field),
      ) ||
      spec.pagination.items === spec.pagination.next)
  )
    throw invalid(
      name,
      "Pagination requires an items field, a distinct next cursor field and a query parameter.",
    )
  const request = spec.request
  if (request !== undefined) {
    if (request?.kind === "notion") {
      if (typeof request.version !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(request.version))
        throw invalid(name, "Expected the Notion-Version date.")
    } else if (
      request?.kind === "sanity" &&
      typeof request.groq === "string" &&
      request.groq.trim()
    ) {
      url.searchParams.set("query", request.groq)
    } else if (
      request?.kind === "contentful" &&
      typeof request.contentType === "string" &&
      request.contentType &&
      (request.locale === undefined || (typeof request.locale === "string" && !!request.locale))
    ) {
      url.searchParams.set("content_type", request.contentType)
      if (request.locale) url.searchParams.set("locale", request.locale)
    } else
      throw invalid(
        name,
        "Expected a Notion API version, a Sanity GROQ query or a Contentful content type.",
      )
  }
  if (spec.pagination && url.searchParams.has(spec.pagination.parameter))
    throw invalid(name, "The cursor parameter conflicts with the fixed request query.")
  return url
}
function pin(name: string, spec: HttpSource, text: string): Pin {
  const value = JSON.parse(text) as Pin | null
  if (
    value?.schemaVersion !== 1 ||
    value.kind !== "http-json" ||
    value.source !== name ||
    value.url !== endpoint(name, spec).href ||
    value.notionVersion !== (spec.request?.kind === "notion" ? spec.request.version : undefined) ||
    typeof value.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(value.sha256)
  )
    throw invalid(name, "The HTTP source lock differs from its declaration.")
  if (
    value.pagination?.items !== spec.pagination?.items ||
    value.pagination?.next !== spec.pagination?.next ||
    value.pagination?.parameter !== spec.pagination?.parameter ||
    (spec.pagination &&
      (!Array.isArray(value.pages) ||
        !value.pages.length ||
        value.pages.length > 100 ||
        value.pages.some(
          (hash: unknown) => typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash),
        )))
  )
    throw invalid(name, "The HTTP pagination declaration differs from its tracked lock.")
  return value
}
async function cached(root: string, expected: string) {
  const bytes = await readFile(join(root, ".docs-sdk/http", expected)).catch((error) => {
    if (error.code !== "ENOENT") throw error
  })
  return bytes && digest(bytes) === expected ? bytes : undefined
}
async function replace(path: string, bytes: Uint8Array | string) {
  const candidate = path + "." + randomUUID()
  try {
    await writeFile(candidate, bytes, { flag: "wx", mode: 0o600 })
    await rename(candidate, path)
  } finally {
    await rm(candidate, { force: true })
  }
}

async function readPage(
  name: string,
  url: URL,
  token: string | undefined,
  signal: AbortSignal,
  remaining: number,
  notionVersion?: string,
) {
  const response = await readHttpResponse(
    () =>
      fetch(url, {
        headers: {
          Accept: "application/json",
          ...(notionVersion && { "Notion-Version": notionVersion }),
          ...(token && { Authorization: "Bearer " + token }),
        },
        redirect: "manual",
        signal,
      }),
    signal,
  )
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw invalid(name, "The HTTP source returned status " + response.status + ".")
  }
  const bytes = await boundedBytes(
    response,
    remaining,
    () => invalid(name, "The HTTP snapshot exceeds 16 MiB."),
    signal,
  )
  try {
    const data: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))
    return { bytes, data }
  } catch {
    throw invalid(name, "Expected a UTF-8 JSON response.")
  }
}

export async function syncHttpSource(
  root: string,
  name: string,
  spec: HttpSource,
  action: "sync" | "restore",
  checkConfig: () => Promise<void>,
  hostSignal?: AbortSignal,
) {
  const url = endpoint(name, spec)
  const file = name + ".http-lock.json",
    path = join(root, file)
  const previous = await readFile(path, "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error
  })
  if (action === "restore" && !previous)
    throw invalid(name, "Sync the HTTP source to create a tracked lock.")
  const tracked = action === "restore" ? pin(name, spec, previous!) : undefined
  const receipt = (sha256: string) => ({
    source: name,
    lock: file,
    revision: sha256,
    files: 1,
    ownership: "upstream",
  })
  if (tracked && (await cached(root, tracked.sha256))) return receipt(tracked.sha256)
  const token = spec.bearerEnv && process.env[spec.bearerEnv]
  if (spec.bearerEnv && !token)
    throw invalid(
      name,
      "Set the configured bearer token environment variable before synchronization.",
    )
  const notionVersion = spec.request?.kind === "notion" ? spec.request.version : undefined
  const timeout = AbortSignal.timeout(spec.timeoutMs ?? 30_000)
  const signal = hostSignal ? AbortSignal.any([timeout, hostSignal]) : timeout
  const pageUrl = new URL(url)
  const seen = new Set<string>()
  const pages: string[] = [],
    rows: unknown[] = []
  let remaining = limit
  let bytes: Buffer
  for (;;) {
    const page = await readPage(name, pageUrl, token, signal, remaining, notionVersion).catch(
      (error) => {
        if (hostSignal?.aborted)
          throw new DocsError(
            "DOCS_SOURCE_CANCELLED",
            "HTTP source synchronization was cancelled.",
            { source: name },
          )
        throw error
      },
    )
    remaining -= page.bytes.length
    if (!spec.pagination) {
      bytes = page.bytes
      break
    }
    const { items, next, parameter } = spec.pagination
    const data = page.data
    const list: unknown = object(data) && Object.hasOwn(data, items) ? data[items] : undefined
    if (!object(data) || !Array.isArray(list))
      throw invalid(name, "A paginated response must contain the declared item array.")
    for (const row of list as unknown[]) rows.push(row)
    pages.push(digest(page.bytes))
    const cursor = Object.hasOwn(data, next) ? data[next] : undefined
    if (
      spec.request?.kind === "notion" &&
      (data.object !== "list" || data.has_more !== (typeof cursor === "string" && !!cursor))
    )
      throw invalid(name, "Notion returned inconsistent pagination metadata.")
    if (cursor === null || cursor === undefined) {
      bytes = Buffer.from(JSON.stringify(rows))
      break
    }
    if (typeof cursor !== "string" || !cursor || seen.has(cursor) || pages.length >= 100)
      throw invalid(name, "Expected a fresh string cursor within the 100-page limit.")
    seen.add(cursor)
    pageUrl.searchParams.set(parameter, cursor)
  }
  const sha256 = digest(bytes)
  if (
    tracked &&
    (tracked.sha256 !== sha256 ||
      (spec.pagination && JSON.stringify(tracked.pages) !== JSON.stringify(pages)))
  )
    throw invalid(name, "The remote bytes differ from the tracked revision.")
  await checkConfig()
  const current = await readFile(path, "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error
  })
  if (current !== previous)
    throw new DocsError(
      "DOCS_WRITE_CONFLICT",
      "Tracked source lock changed during synchronization.",
      { source: file },
    )
  await mkdir(join(root, ".docs-sdk/http"), { recursive: true, mode: 0o700 })
  await replace(join(root, ".docs-sdk/http", sha256), bytes)
  if (action === "sync") {
    const lock: Pin = {
      schemaVersion: 1,
      kind: "http-json",
      source: name,
      url: url.href,
      sha256,
      ...(notionVersion && { notionVersion }),
      ...(spec.pagination && { pagination: spec.pagination, pages }),
    }
    const text = JSON.stringify(lock, null, 2) + "\n"
    if (previous !== text) await replace(path, text)
  }
  return receipt(sha256)
}

export async function mountHttpSource(root: string, name: string, spec: HttpSource, text?: string) {
  if (!text) throw invalid(name, "Sync the HTTP source before building.")
  const locked = pin(name, spec, text),
    bytes = await cached(root, locked.sha256)
  if (!bytes)
    throw invalid(name, "The verified HTTP snapshot is missing. Restore its lock before building.")
  return {
    text: bytes.toString("utf8"),
    revision: locked.sha256,
    bytes: () => new Uint8Array(bytes),
  }
}
