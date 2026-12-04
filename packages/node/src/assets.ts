import type { SourceAsset } from "@docs-sdk-dev/core/sources"
import { createHash } from "node:crypto"
import { isIP } from "node:net"
import { DocsError, isSourceAssetPath, type ReadSource } from "@docs-sdk-dev/core"
import { boundedBytes, readHttpResponse } from "./source-http-response.js"
import { fetchPublicAsset, publicAddress } from "./remote-asset.js"

const starts = (bytes: Buffer, signature: Uint8Array | string) =>
  bytes.subarray(0, signature.length).equals(Buffer.from(signature))
const media = {
  "image/png": ["png", (b: Buffer) => starts(b, Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10))],
  "image/jpeg": ["jpg", (b: Buffer) => starts(b, Uint8Array.of(255, 216, 255))],
  "image/gif": ["gif", (b: Buffer) => starts(b, "GIF87a") || starts(b, "GIF89a")],
  "image/webp": ["webp", (b: Buffer) => starts(b, "RIFF") && starts(b.subarray(8), "WEBP")],
  "image/avif": [
    "avif",
    (b: Buffer) => starts(b.subarray(4), "ftypavif") || starts(b.subarray(4), "ftypavis"),
  ],
  "audio/mpeg": [
    "mp3",
    (b: Buffer) => starts(b, "ID3") || (b.length >= 2 && b[0] === 255 && (b[1]! & 0xe0) === 0xe0),
  ],
  "video/mp4": ["mp4", (b: Buffer) => b.length >= 12 && starts(b.subarray(4), "ftyp")],
  "application/pdf": ["pdf", (b: Buffer) => starts(b, "%PDF-")],
} as const
export type AssetMediaType = keyof typeof media

export type AssetInput = {
  id: string
  access?: SourceAsset["access"]
  /** Optional pin for the input before any transform. */
  sha256?: string
} & (
  | { kind: "file"; path: string; mediaType: AssetMediaType }
  | { kind: "external"; name: string; mediaType: AssetMediaType }
  | { kind: "remote"; url: string; mediaType?: AssetMediaType }
  | {
      kind: "generated"
      revision: string
      mediaType: AssetMediaType
      generate(signal: AbortSignal): Uint8Array | Promise<Uint8Array>
    }
)

export interface AssetTransform {
  id: string
  version: string
  transform(input: { bytes: Uint8Array; mediaType: AssetMediaType; signal: AbortSignal }):
    | {
        bytes: Uint8Array
        mediaType: AssetMediaType
      }
    | Promise<{ bytes: Uint8Array; mediaType: AssetMediaType }>
}

export interface AssetResolverOptions {
  /** Use the producer's captured file reader to retain source dependency tracking. */
  read?: ReadSource
  /** Exact HTTPS origins. Remote reads are disabled by default. */
  remoteOrigins?: readonly string[]
  /** Trusted transport override. It must enforce public DNS pinning and forbid redirects. */
  remoteFetch?: typeof fetch
  /** A project-relative output directory. */
  prefix?: string
  maxBytes?: number
  timeoutMs?: number
  /** Opt-in, bounded memory cache for pinned input bytes and transformed output. */
  cacheBytes?: number
}

const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
const invalid = (source: string, message: string) =>
  new DocsError("DOCS_ASSET_INVALID", message, { source })
function check(bytes: Uint8Array, type: string, limit: number, id: string) {
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > limit)
    throw invalid(id, "Asset is empty or exceeds the configured byte limit.")
  if (!Object.hasOwn(media, type) || !media[type as AssetMediaType][1](Buffer.from(bytes)))
    throw invalid(id, "Asset bytes do not match a supported media type.")
  return type as AssetMediaType
}

type Captured = { bytes: Uint8Array; mediaType: AssetMediaType }
type Source =
  | { kind: "file"; path: string }
  | { kind: "external"; name: string }
  | { kind: "remote"; origin: string }
  | { kind: "generated"; revision: string }

export function createAssetResolver(options: AssetResolverOptions = {}) {
  const {
    prefix = "resource-assets/media",
    maxBytes = 32 * 1024 * 1024,
    timeoutMs = 15_000,
    cacheBytes = 0,
  } = options
  if (
    !isSourceAssetPath(prefix) ||
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1 ||
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 2 ** 31 - 1 ||
    !Number.isSafeInteger(cacheBytes) ||
    cacheBytes < 0
  )
    throw invalid("assets", "Invalid asset directory, byte budget or timeout.")
  const origins = new Set(options.remoteOrigins ?? [])
  for (const value of origins) {
    const url = URL.parse(value)
    if (url?.origin !== value || url.protocol !== "https:")
      throw invalid("remoteOrigins", "Expected exact HTTPS origins.")
  }

  let size = 0
  const cache = new Map<string, Captured>()
  function reuse(key: string) {
    const entry = cache.get(key)
    if (entry) {
      cache.delete(key)
      cache.set(key, entry)
    }
    return entry
  }
  function remember(key: string, entry: Captured) {
    if (entry.bytes.length > cacheBytes || reuse(key)) return entry
    while (size + entry.bytes.length > cacheBytes) {
      const oldest = cache.keys().next().value!
      size -= cache.get(oldest)!.bytes.length
      cache.delete(oldest)
    }
    const saved = { ...entry, bytes: Uint8Array.from(entry.bytes) }
    size += saved.bytes.length
    cache.set(key, saved)
    return saved
  }

  async function remote(url: URL, signal: AbortSignal, id: string): Promise<Captured> {
    try {
      const response = await readHttpResponse(
        () =>
          options.remoteFetch
            ? options.remoteFetch(url, { signal, redirect: "error", credentials: "omit" })
            : fetchPublicAsset(url, signal),
        signal,
      )
      const type = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? ""
      const declared = response.headers.get("content-length")
      const encoding = response.headers.get("content-encoding")
      if (
        response.status !== 200 ||
        response.redirected ||
        !response.body ||
        (encoding && encoding !== "identity") ||
        !Object.hasOwn(media, type) ||
        (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > maxBytes))
      ) {
        await response.body?.cancel()
        throw invalid(
          id,
          "Remote asset returned an unsupported response or exceeded the byte limit.",
        )
      }
      const bytes = await boundedBytes(
        response,
        maxBytes,
        () => invalid(id, "Remote asset exceeds the byte limit."),
        signal,
      )
      return { bytes, mediaType: check(bytes, type, maxBytes, id) }
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof DocsError) throw error
      // Do not include upstream URLs, transport errors, signed query parameters or response bodies.
      throw invalid(id, "Could not fetch the approved HTTPS asset from a public address.")
    }
  }

  async function capture(input: AssetInput, signal: AbortSignal, transform?: AssetTransform) {
    const { id } = input
    if (!id?.trim() || (input.sha256 !== undefined && !/^[a-f0-9]{64}$/.test(input.sha256)))
      throw invalid("assets", "Expected an asset ID and an optional SHA-256 pin.")
    signal.throwIfAborted()
    let source: Source
    let read: () => Promise<Captured>
    if (input.kind === "remote") {
      const url = URL.parse(input.url)
      const hostname = url?.hostname.replace(/^\[|\]$/g, "") ?? ""
      if (
        !url ||
        url.username ||
        url.password ||
        url.hash ||
        !origins.has(url.origin) ||
        (isIP(hostname) && !publicAddress(hostname)) ||
        /(?:^|\.)(?:localhost|local)\.?$/i.test(hostname)
      )
        throw invalid(id, "Remote asset origin is not approved.")
      source = { kind: "remote", origin: url.origin }
      read = () => remote(url, signal, id)
    } else if (input.kind === "file" || input.kind === "external") {
      const reader = options.read
      if (input.kind === "file") {
        if (!isSourceAssetPath(input.path) || !reader)
          throw invalid(id, "Local assets need a relative source path and a captured file reader.")
        source = { kind: "file", path: input.path }
      } else {
        if (!input.name?.trim() || !reader?.external)
          throw invalid(
            id,
            "External assets need a named input granted by the captured source host.",
          )
        source = { kind: "external", name: input.name }
      }
      read = async () => {
        const file =
          input.kind === "file" ? await reader(input.path) : await reader.external!(input.name)
        if (!file.bytes)
          throw invalid(id, "The source host does not expose captured binary inputs.")
        return { bytes: file.bytes(), mediaType: input.mediaType }
      }
    } else {
      if (!input.revision?.trim())
        throw invalid(id, "Generated assets need an implementation revision.")
      source = { kind: "generated", revision: input.revision }
      read = async () => ({ bytes: await input.generate(signal), mediaType: input.mediaType })
    }

    // Always read captured inputs so their dependencies are recorded for the build.
    const key =
      input.kind === "remote" && input.sha256
        ? JSON.stringify(["remote", digest(Buffer.from(input.url)), input.mediaType, input.sha256])
        : undefined
    let asset = (key && reuse(key)) || (await read())
    signal.throwIfAborted()
    check(asset.bytes, asset.mediaType, maxBytes, id)
    if (input.mediaType && asset.mediaType !== input.mediaType)
      throw invalid(id, "Asset media type differs from the declaration.")
    const inputRevision = digest(asset.bytes)
    if (input.sha256 && input.sha256 !== inputRevision)
      throw invalid(id, "Asset bytes differ from the expected SHA-256.")
    if (key) remember(key, asset)

    if (transform) {
      if (!transform.id?.trim() || !transform.version?.trim())
        throw invalid(id, "Asset transforms need an ID and version.")
      const key = JSON.stringify([
        "transform",
        transform.id,
        transform.version,
        asset.mediaType,
        inputRevision,
      ])
      asset =
        reuse(key) ??
        (await transform.transform({ ...asset, bytes: Uint8Array.from(asset.bytes), signal }))
      signal.throwIfAborted()
      check(asset.bytes, asset.mediaType, maxBytes, id)
      remember(key, asset)
    }

    const revision = digest(asset.bytes)
    const path = prefix + "/" + revision + "." + media[asset.mediaType][0]
    const projection: SourceAsset = {
      path,
      bytes: Uint8Array.from(asset.bytes),
      ...(input.access !== undefined && { access: input.access }),
    }
    return {
      asset: projection,
      href: "/" + path,
      metadata: {
        id,
        source,
        inputRevision,
        revision,
        bytes: projection.bytes.byteLength,
        mediaType: asset.mediaType,
        ...(transform && { transform: { id: transform.id, version: transform.version } }),
      },
    }
  }

  return {
    async resolve(
      input: AssetInput,
      settings?: { signal?: AbortSignal; transform?: AssetTransform },
    ) {
      const timeout = AbortSignal.timeout(timeoutMs)
      const signals = [timeout, settings?.signal, options.read?.signal].filter(
        (signal) => signal !== undefined,
      )
      const signal = AbortSignal.any(signals)
      signal.throwIfAborted()
      let abort!: () => void
      const stop = new Promise<never>((_, reject) => {
        abort = () =>
          reject(
            timeout.aborted && signal.reason === timeout.reason
              ? invalid(input.id, "Asset resolution exceeded the timeout.")
              : signal.reason,
          )
        signal.addEventListener("abort", abort, { once: true })
      })
      try {
        return await Promise.race([capture(input, signal, settings?.transform), stop])
      } finally {
        signal.removeEventListener("abort", abort)
      }
    },
  }
}
