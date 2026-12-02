import { createHash, randomUUID } from "node:crypto"
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { DocsError } from "@docs-sdk-dev/core"

type HttpSource = { kind: "http-json"; url: string; bearerEnv?: string }
type Pin = { schemaVersion: 1; kind: "http-json"; source: string; url: string; sha256: string }
const limit = 16 * 1024 * 1024
const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
const invalid = (source: string, message: string) => new DocsError("DOCS_HTTP_SOURCE", message, { source })

function endpoint(name: string, spec: HttpSource) {
  let url: URL
  try { url = new URL(spec.url) } catch { throw invalid(name, "Expected an absolute HTTP JSON endpoint.") }
  if (!(url.protocol === "https:" || url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    || url.username || url.password || url.hash || url.search)
    throw invalid(name, "Use HTTPS or loopback HTTP with a credential-free endpoint path.")
  if (spec.bearerEnv !== undefined && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(spec.bearerEnv)) throw invalid(name, "Expected a bearer token environment variable name.")
  return url
}
function pin(name: string, spec: HttpSource, text: string): Pin {
  const value = JSON.parse(text)
  if (value?.schemaVersion !== 1 || value.kind !== "http-json" || value.source !== name || value.url !== endpoint(name, spec).href
    || typeof value.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(value.sha256)) throw invalid(name, "The HTTP source lock differs from its declaration.")
  return value
}
async function cached(root: string, expected: string) {
  const bytes = await readFile(join(root, ".docs-sdk/http", expected)).catch(error => { if (error.code !== "ENOENT") throw error })
  return bytes && digest(bytes) === expected ? bytes : undefined
}
async function replace(path: string, bytes: Uint8Array | string) {
  const candidate = path + "." + randomUUID()
  try {
    await writeFile(candidate, bytes, { flag: "wx", mode: 0o600 })
    await rename(candidate, path)
  } finally { await rm(candidate, { force: true }) }
}

export async function syncHttpSource(root: string, name: string, spec: HttpSource, action: "sync" | "restore",
  checkConfig: () => Promise<void>) {
  const url = endpoint(name, spec)
  const file = name + ".http-lock.json", path = join(root, file)
  const previous = await readFile(path, "utf8").catch(error => { if (error.code !== "ENOENT") throw error })
  if (action === "restore" && !previous) throw invalid(name, "Sync the HTTP source to create a tracked lock.")
  const tracked = action === "restore" ? pin(name, spec, previous!) : undefined
  const receipt = (sha256: string) => ({ source: name, lock: file, revision: sha256, files: 1, ownership: "upstream" })
  if (tracked && await cached(root, tracked.sha256)) return receipt(tracked.sha256)
  const token = spec.bearerEnv && process.env[spec.bearerEnv]
  if (spec.bearerEnv && !token) throw invalid(name, "Set the configured bearer token environment variable before synchronization.")
  const response = await fetch(url, { headers: { Accept: "application/json", ...(token && { Authorization: "Bearer " + token }) },
    redirect: "manual", signal: AbortSignal.timeout(30_000) })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw invalid(name, "The HTTP source returned status " + response.status + ".")
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (total > limit) { await reader.cancel(); throw invalid(name, "The HTTP snapshot exceeds 16 MiB.") }
      chunks.push(value)
    }
  } finally { reader.releaseLock() }
  const bytes = Buffer.concat(chunks), sha256 = digest(bytes)
  if (tracked && tracked.sha256 !== sha256) throw invalid(name, "The remote bytes differ from the tracked revision.")
  try { JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) } catch { throw invalid(name, "Expected a UTF-8 JSON response.") }
  await checkConfig()
  const current = await readFile(path, "utf8").catch(error => { if (error.code !== "ENOENT") throw error })
  if (current !== previous) throw new DocsError("DOCS_WRITE_CONFLICT", "Tracked source lock changed during synchronization.", { source: file })
  await mkdir(join(root, ".docs-sdk/http"), { recursive: true, mode: 0o700 })
  await replace(join(root, ".docs-sdk/http", sha256), bytes)
  if (action === "sync") {
    const lock: Pin = { schemaVersion: 1, kind: "http-json", source: name, url: url.href, sha256 }
    const text = JSON.stringify(lock, null, 2) + "\n"
    if (previous !== text) await replace(path, text)
  }
  return receipt(sha256)
}

export async function mountHttpSource(root: string, name: string, spec: HttpSource, text?: string) {
  if (!text) throw invalid(name, "Sync the HTTP source before building.")
  const locked = pin(name, spec, text), bytes = await cached(root, locked.sha256)
  if (!bytes) throw invalid(name, "The verified HTTP snapshot is missing. Restore its lock before building.")
  return { text: bytes.toString("utf8"), revision: locked.sha256, bytes: () => new Uint8Array(bytes) }
}
