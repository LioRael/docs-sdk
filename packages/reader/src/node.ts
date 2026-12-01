import { createHash } from "node:crypto"
import { readFile, realpath } from "node:fs/promises"
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { openDocumentModule } from "./module.js"
export * from "./module.js"

type Software = { name: string; version: string; docsSdk?: unknown }
type Location = { directory: string; manifest: Software }
const missing = (error: unknown) => (error as NodeJS.ErrnoException)?.code === "ENOENT"
const packageName = /^(?:@[a-z0-9_~-][a-z0-9._~-]*\/)?[a-z0-9_~-][a-z0-9._~-]*$/i

/** Resolve physical node_modules installs (including workspace symlinks) from the actual importing directory. */
export async function findInstalledPackage(fromDirectory: string, name: string, options: { projectRoot?: string } = {}): Promise<Location | undefined> {
  if (!packageName.test(name)) throw new Error(`Invalid package name: ${name}`)
  const boundary = options.projectRoot ? await realpath(options.projectRoot) : undefined
  async function locate(directory: string, self: boolean) {
    let manifest
    try {
      const path = await realpath(join(directory, "package.json"))
      if (boundary) within(boundary, path)
      manifest = JSON.parse(await readFile(path, "utf8"))
    }
    catch (error) { if (missing(error)) return; throw error }
    if (self && manifest?.name !== name) return
    if (manifest?.name !== name || typeof manifest.version !== "string" || !manifest.version)
      throw new Error(`Installed package does not identify ${name} and an exact version at ${directory}.`)
    const location = await realpath(directory)
    if (boundary && location !== boundary) within(boundary, location)
    return { directory: location, manifest: manifest as Software }
  }
  let directory = await realpath(fromDirectory)
  if (boundary && directory !== boundary) within(boundary, directory)
  for (;;) {
    const found = await locate(directory, true) ?? await locate(join(directory, "node_modules", name), false)
    if (found) return found
    const parent = dirname(directory)
    if (parent === directory || boundary === directory) return
    directory = parent
  }
}

type Declaration = { schemaVersion: 1; inventoryRevision: string } & (
  { distribution: "embedded" } | { distribution: "sidecar"; package: string } | { distribution: "remote"; base: string }
)
function declaration(value: unknown): Declaration {
  const item = value as Partial<Declaration> | null
  if (!item || item.schemaVersion !== 1 || typeof item.inventoryRevision !== "string" || !/^[a-f0-9]{64}$/.test(item.inventoryRevision)
    || !(item.distribution === "embedded" || item.distribution === "sidecar" && typeof item.package === "string" && packageName.test(item.package)
      || item.distribution === "remote" && typeof item.base === "string"))
    throw new Error("Invalid version 1 docsSdk package declaration.")
  return item as Declaration
}

function relativeArtifact(path: string) {
  if (!path || /[\\%?#:\x00-\x1f]/.test(path) || path.split("/").some(part => !part || part === "." || part === ".."))
    throw new Error("Invalid relative documentation artifact path.")
  return path
}
function within(root: string, path: string) {
  const child = relative(root, path)
  if (!child || child === ".." || child.startsWith(".." + sep) || isAbsolute(child)) throw new Error("Documentation path escapes its package.")
  return path
}
function remoteBase(value: string) {
  const url = new URL(value)
  if (!["http:", "https:"].includes(url.protocol) || url.search || url.hash || url.username || url.password)
    throw new Error("Expected an HTTP(S) publication directory without credentials, query, or fragment.")
  if (!url.pathname.endsWith("/")) url.pathname += "/"
  return url.href
}

export async function discoverDocumentation(fromDirectory: string, name: string, options: { remoteBases?: readonly string[]; projectRoot?: string } = {}) {
  const installed = await findInstalledPackage(fromDirectory, name, options)
  if (!installed) return { status: "package-missing" as const, package: name }
  const software = { name, version: installed.manifest.version }
  if (installed.manifest.docsSdk === undefined) return { status: "declaration-missing" as const, software }
  const source = declaration(installed.manifest.docsSdk)
  const inventoryRevision = source.inventoryRevision
  let readBytes: (path: string) => Promise<Uint8Array>
  if (source.distribution === "remote") {
    const base = remoteBase(source.base)
    if (!(options.remoteBases ?? []).some(allowed => remoteBase(allowed) === base)) return { status: "remote-denied" as const, software, base }
    readBytes = async path => {
      const encoded = relativeArtifact(path).split("/").map(encodeURIComponent).join("/")
      const response = await fetch(new URL(inventoryRevision + "/" + encoded, base), { redirect: "error", credentials: "omit" })
      if (!response.ok) throw new Error(`Missing remote documentation artifact ${path} (HTTP ${response.status}).`)
      return new Uint8Array(await response.arrayBuffer())
    }
  } else {
    const owner = source.distribution === "embedded" ? installed : await findInstalledPackage(fromDirectory, source.package, options)
    if (!owner) return { status: "sidecar-missing" as const, software }
    const root = within(owner.directory, await realpath(resolve(owner.directory, "docs", inventoryRevision)))
    readBytes = async path => readFile(within(root, await realpath(join(root, relativeArtifact(path)))))
  }
  return openDocumentModule(inventoryRevision, software, {
    readBytes, sha256: bytes => createHash("sha256").update(bytes).digest("hex"),
  })
}
