import { DocsError } from "@docs-sdk-dev/core"
import { digest as sha256, inventoryPath } from "@docs-sdk-dev/node/internal/artifacts"
import {
  decodeArtifactInventory,
  isPublicationPath,
  openPinnedReader,
  type ArtifactInventory,
} from "@docs-sdk-dev/reader"
import type { PublicationSource } from "./operations.js"

/**
 * A deployed static Docs SDK site read over HTTP(S). The site's `artifacts.json` names every published file with its
 * size and SHA-256, and the SHA-256 of `artifacts.json` itself identifies the active publication. Reads fetch only
 * the files a call needs and verify them against that inventory; verified bytes are cached by digest.
 */
export interface RemoteSiteOptions {
  /** The URL the site is served from, including its mount path, such as `https://example.com/docs/`. */
  url: string | URL
  /** Require this inventory SHA-256 and refuse any other active publication. */
  pin?: string
  /** Maximum bytes of verified files kept in memory. Default 64 MiB. */
  cacheBytes?: number
  /** How long an unchanged active publication is assumed before `artifacts.json` is fetched again. Default 30 seconds. */
  refreshMs?: number
  /** Per-request timeout. Default 30 seconds. */
  timeoutMs?: number
  /** Maximum size of `artifacts.json`. Default 32 MiB. */
  maxInventoryBytes?: number
  /** Transport, for hosts and tests that supply their own. Defaults to the global `fetch`. */
  fetch?: typeof globalThis.fetch
}

/** Normalize a site URL to the directory its files are served from. */
export function remoteSiteUrl(value: string | URL) {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new DocsError(
      "DOCS_REMOTE_URL",
      `Expected an absolute site URL, not ${JSON.stringify(String(value))}.`,
    )
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw new DocsError(
      "DOCS_REMOTE_URL",
      "Expected an http or https site URL without credentials, query or fragment.",
    )
  if (url.pathname.endsWith("/index.html"))
    url.pathname = url.pathname.slice(0, -"index.html".length)
  if (!url.pathname.endsWith("/")) url.pathname += "/"
  return url.href
}

type Opened = Awaited<ReturnType<typeof openPinnedReader>> & { inventoryRevision: string }
type Active = {
  revision: string
  bytes: Uint8Array
  inventory: ArtifactInventory
  etag?: string
  checkedAt: number
  opened?: Promise<Opened>
}

export function openRemoteSite(options: RemoteSiteOptions) {
  const url = remoteSiteUrl(options.url)
  const pin = options.pin
  if (pin !== undefined && !/^[a-f0-9]{64}$/.test(pin))
    throw new DocsError(
      "DOCS_REMOTE_PIN",
      "--pin takes the 64 lowercase hex digits of an artifacts.json SHA-256.",
    )
  const transport = options.fetch ?? globalThis.fetch
  const cacheLimit = options.cacheBytes ?? 64 * 1024 * 1024
  const refreshMs = options.refreshMs ?? 30_000
  const timeoutMs = options.timeoutMs ?? 30_000
  const maxInventoryBytes = options.maxInventoryBytes ?? 32 * 1024 * 1024
  const stats = { requests: 0, bytes: 0, cacheHits: 0 }
  /** Verified bytes by SHA-256, least recently used first. */
  const cache = new Map<string, Uint8Array>()
  let cached = 0
  const pending = new Map<string, Promise<Uint8Array>>()
  let active: Active | undefined
  let checking: Promise<Active> | undefined

  async function fetchBytes(
    path: string,
    limit: number,
    previous?: Active,
  ): Promise<{ bytes: Uint8Array; etag?: string }> {
    const target = new URL(path.split("/").map(encodeURIComponent).join("/"), url)
    let response: Response
    try {
      response = await transport(target, {
        redirect: "error",
        credentials: "omit",
        signal: AbortSignal.timeout(timeoutMs),
        ...(path === inventoryPath && {
          headers: {
            "cache-control": "no-cache",
            ...(previous?.etag && { "if-none-match": previous.etag }),
          },
        }),
      })
    } catch (error) {
      throw new DocsError(
        "DOCS_REMOTE_FETCH",
        `Could not fetch ${target.href}: ${error instanceof Error ? error.message : String(error)}`,
        { source: path },
      )
    }
    stats.requests++
    const etag = response.headers.get("etag")?.match(/^(?:W\/)?"[!#-~]*"$/)?.[0]
    if (response.status === 304 && previous?.etag) {
      // A validator only permits reuse of already verified bytes. It never substitutes for a pin.
      if (etag && etag !== previous.etag) return fetchBytes(path, limit)
      stats.cacheHits++
      return { bytes: previous.bytes, etag: previous.etag }
    }
    if (!response.ok) {
      await response.body?.cancel()
      if (path === inventoryPath && (response.status === 404 || response.status === 410))
        throw new DocsError(
          "DOCS_REMOTE_PUBLICATION_MISSING",
          `No Docs SDK publication at ${url}: artifacts.json is missing. Use the URL the site is served from, including its mount path, and deploy it with a version that writes artifacts.json.`,
          { source: path },
        )
      throw new DocsError("DOCS_REMOTE_FETCH", `${target.href} answered HTTP ${response.status}.`, {
        source: path,
      })
    }
    const declared = Number(response.headers.get("content-length") ?? NaN)
    const tooLarge = () =>
      new DocsError("DOCS_ARTIFACT_INTEGRITY", `${path} is larger than ${limit} bytes.`, {
        source: path,
      })
    if (
      Number.isFinite(declared) &&
      declared > limit &&
      !response.headers.get("content-encoding")
    ) {
      await response.body?.cancel()
      throw tooLarge()
    }
    // Read at most one byte past the limit, so an oversized or endless body is never buffered whole.
    const chunks: Uint8Array[] = []
    let total = 0
    if (response.body)
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        total += chunk.byteLength
        if (total > limit) {
          await response.body.cancel().catch(() => {})
          throw tooLarge()
        }
        chunks.push(chunk)
      }
    stats.bytes += total
    const bytes = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }
    return { bytes, etag }
  }

  function remember(digest: string, bytes: Uint8Array) {
    if (bytes.byteLength > cacheLimit || cache.has(digest)) return
    cache.set(digest, bytes)
    cached += bytes.byteLength
    for (const [key, value] of cache) {
      if (cached <= cacheLimit) break
      cache.delete(key)
      cached -= value.byteLength
    }
  }

  function mismatch(revision: string) {
    return new DocsError(
      "DOCS_REMOTE_PIN_MISMATCH",
      `${url} now publishes inventory ${revision}, not the pinned ${pin}. Review the new publication, then pin its SHA-256 or omit --pin to follow the active site.`,
      { source: inventoryPath },
    )
  }

  /** Fetch artifacts.json and identify the active publication by its SHA-256. */
  async function check(force: boolean, pinned: boolean): Promise<Active> {
    // Bypass conditional requests on integrity retries. A weak ETag cannot identify exact pinned bytes.
    const previous = force || (pinned && active?.etag?.startsWith("W/")) ? undefined : active
    const { bytes, etag } = await fetchBytes(inventoryPath, maxInventoryBytes, previous)
    const revision = bytes === active?.bytes ? active.revision : sha256(bytes)
    if (pin !== undefined && revision !== pin) throw mismatch(revision)
    if (active?.revision === revision) {
      active.etag = etag
      active.checkedAt = Date.now()
      return active
    }
    let inventory: ArtifactInventory
    try {
      inventory = decodeArtifactInventory(bytes)
    } catch (error) {
      throw new DocsError(
        "DOCS_ARTIFACT_INTEGRITY",
        `${url}artifacts.json is not a Docs SDK artifact inventory: ${error instanceof Error ? error.message : String(error)}`,
        { source: inventoryPath },
      )
    }
    active = { revision, bytes, inventory, etag, checkedAt: Date.now() }
    return active
  }
  function current(force = false, expectedInventoryRevision?: string) {
    if (!force && active && Date.now() - active.checkedAt < refreshMs)
      return Promise.resolve(active)
    checking ??= check(force, !!(pin || expectedInventoryRevision)).finally(() => {
      checking = undefined
    })
    return checking
  }

  /** Read one published file of a known publication: from the digest cache, or fetched once and verified. */
  function readArtifact(state: Active, path: string) {
    if (path === inventoryPath) return Promise.resolve(state.bytes)
    if (!isPublicationPath(path) || !Object.hasOwn(state.inventory.files, path))
      return Promise.reject(
        new DocsError(
          "DOCS_ARTIFACT_INTEGRITY",
          "Artifact is absent from the pinned publication.",
          { source: path },
        ),
      )
    const expected = state.inventory.files[path]!
    const hit = cache.get(expected.sha256)
    if (hit) {
      stats.cacheHits++
      cache.delete(expected.sha256)
      cache.set(expected.sha256, hit)
      return Promise.resolve(hit)
    }
    let read = pending.get(expected.sha256)
    if (!read) {
      read = (async () => {
        const { bytes } = await fetchBytes(path, expected.bytes)
        if (bytes.byteLength !== expected.bytes || sha256(bytes) !== expected.sha256) {
          // The site was probably redeployed since its inventory was read. Say so rather than report corruption.
          const latest = await current(true)
          if (latest.revision !== state.revision)
            throw new DocsError(
              "DOCS_REMOTE_CHANGED",
              `${url} published inventory ${latest.revision} during the read. Retry the call.`,
              { source: path },
            )
          throw new DocsError(
            "DOCS_ARTIFACT_INTEGRITY",
            "Artifact bytes differ from the published inventory.",
            { source: path },
          )
        }
        remember(expected.sha256, bytes)
        return bytes
      })().finally(() => pending.delete(expected.sha256))
      pending.set(expected.sha256, read)
    }
    return read
  }

  const source: PublicationSource & {
    url: string
    pin?: string
    /** The active publication's inventory SHA-256 and build revision. */
    active(): Promise<{ inventoryRevision: string; buildRevision: string; basePath: string }>
    latest(): Promise<Opened>
    stats(): typeof stats & { cachedBytes: number }
  } = {
    url,
    ...(pin !== undefined && { pin }),
    async open(expectedInventoryRevision?: string) {
      const state = await current(false, expectedInventoryRevision)
      if (expectedInventoryRevision !== undefined && expectedInventoryRevision !== state.revision)
        throw new DocsError(
          "DOCS_ARTIFACT_INTEGRITY",
          `Inventory revision differs from the expected SHA-256: ${url} publishes ${state.revision}.`,
          { source: inventoryPath },
        )
      state.opened ??= openPinnedReader(state.revision, {
        sha256,
        readBytes: (path) => readArtifact(state, path),
      }).then((opened) => ({ ...opened, inventoryRevision: state.revision }))
      state.opened.catch(() => {
        if (active === state) state.opened = undefined
      })
      return state.opened
    },
    /** The publication opened most recently, without checking the site again; opens it when none is open. */
    latest: () => active?.opened ?? source.open(),
    async active() {
      const opened = await source.open()
      return {
        inventoryRevision: opened.inventoryRevision,
        buildRevision: opened.buildRevision,
        basePath: opened.manifest.basePath ?? "",
      }
    },
    stats: () => ({ ...stats, cachedBytes: cached }),
  }
  return source
}
export type RemoteSite = ReturnType<typeof openRemoteSite>
