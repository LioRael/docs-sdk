import { fileURLToPath } from "node:url"
import { createHash } from "node:crypto"
import { lstat, readFile, realpath } from "node:fs/promises"
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { isSoftwarePackageName, openDocumentModule } from "./module.js"
export * from "./module.js"

type Software = { name: string; version: string; docsSdk?: unknown }
type Location = { directory: string; manifest: Software }
const missing = (error: unknown) => (error as NodeJS.ErrnoException)?.code === "ENOENT"

/** Resolve physical node_modules installs (including workspace symlinks) from the actual importing directory. */
export async function findInstalledPackage(
  fromDirectory: string,
  name: string,
  options: { projectRoot?: string } = {},
): Promise<Location | undefined> {
  if (!isSoftwarePackageName(name)) throw new Error(`Invalid package name: ${name}`)
  const boundary = options.projectRoot ? await realpath(options.projectRoot) : undefined
  async function metadata(directory: string) {
    try {
      const path = await realpath(join(directory, "package.json"))
      if (boundary) within(boundary, path)
      return JSON.parse(await readFile(path, "utf8")) as Software | null
    } catch (error) {
      if (missing(error)) return
      throw error
    }
  }
  async function location(directory: string, manifest: Software | null) {
    if (manifest?.name !== name || typeof manifest.version !== "string" || !manifest.version)
      throw new Error(
        `Installed package does not identify ${name} and an exact version at ${directory}.`,
      )
    const path = await realpath(directory)
    if (boundary && path !== boundary) within(boundary, path)
    return { directory: path, manifest }
  }
  let directory = await realpath(fromDirectory)
  if (boundary && directory !== boundary) within(boundary, directory)
  const ancestors = []
  for (;;) {
    ancestors.push(directory)
    const parent = dirname(directory)
    if (parent === directory || boundary === directory) break
    directory = parent
  }
  // Only the closest package scope can be a self-reference. An enclosing monorepo is a different package.
  for (const current of ancestors) {
    if (basename(current) === "node_modules") break
    const manifest = await metadata(current)
    if (manifest === undefined) continue
    if (manifest?.name === name) return location(current, manifest)
    break
  }
  for (const current of ancestors) {
    if (basename(current) === "node_modules") continue
    const directory = join(current, "node_modules", name)
    try {
      await lstat(directory)
    } catch (error) {
      if (missing(error)) continue
      throw error
    }
    const manifest = await metadata(directory)
    if (manifest === undefined)
      throw new Error(`Installed package metadata missing for ${name} at ${directory}.`)
    return location(directory, manifest)
  }
}

type Declaration = { schemaVersion: 1; inventoryRevision: string } & (
  | { distribution: "embedded" }
  | { distribution: "sidecar"; package: string }
  | { distribution: "remote"; base: string }
)
function declaration(value: unknown): Declaration {
  const item = value as Partial<Declaration> | null
  if (
    !item ||
    item.schemaVersion !== 1 ||
    typeof item.inventoryRevision !== "string" ||
    !/^[a-f0-9]{64}$/.test(item.inventoryRevision) ||
    !(
      item.distribution === "embedded" ||
      (item.distribution === "sidecar" &&
        typeof item.package === "string" &&
        isSoftwarePackageName(item.package)) ||
      (item.distribution === "remote" && typeof item.base === "string")
    )
  )
    throw new Error("Invalid version 1 docsSdk package declaration.")
  return item as Declaration
}

function relativeArtifact(path: string) {
  if (
    !path ||
    /[\\%?#:\x00-\x1f]/.test(path) ||
    path.split("/").some((part) => !part || part === "." || part === "..")
  )
    throw new Error("Invalid relative documentation artifact path.")
  return path
}
function within(root: string, path: string) {
  const child = relative(root, path)
  if (!child || child === ".." || child.startsWith(".." + sep) || isAbsolute(child))
    throw new Error("Documentation path escapes its package.")
  return path
}
function remoteBase(value: string) {
  const url = new URL(value)
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw new Error(
      "Expected an HTTP(S) publication directory without credentials, query, or fragment.",
    )
  if (!url.pathname.endsWith("/")) url.pathname += "/"
  return url.href
}

export interface InstallationRead {
  from: string
  name: string
  version?: string
  manifest?: string
}
export interface DiscoveryOptions {
  remoteBases?: readonly string[]
  projectRoot?: string
  /** Observe actual package lookups, including missing packages and nested import origins. */
  onInstallation?: (read: InstallationRead) => void
}
class MissingPublication extends Error {}

/** A single operation sees each installed package declaration and opened publication exactly once. */
export function createDocumentationResolver(fromDirectory: string, options: DiscoveryOptions = {}) {
  const locations = new Map<string, Promise<Location | undefined>>()
  const publications = new Map<string, ReturnType<typeof openInstalled>>()
  function find(name: string) {
    let location = locations.get(name)
    if (!location) {
      location = findInstalledPackage(fromDirectory, name, options).then((installed) => {
        options.onInstallation?.({
          from: fromDirectory,
          name,
          ...(installed && {
            version: installed.manifest.version,
            manifest: join(installed.directory, "package.json"),
          }),
        })
        return installed
      })
      locations.set(name, location)
    }
    return location
  }
  return {
    find,
    open(name: string) {
      let publication = publications.get(name)
      if (!publication) {
        publication = openInstalled(name, find, options)
        publications.set(name, publication)
      }
      return publication
    },
  }
}

export function discoverDocumentation(
  fromDirectory: string,
  name: string,
  options: DiscoveryOptions = {},
) {
  return createDocumentationResolver(fromDirectory, options).open(name)
}

/** Resolve documentation relative to an importing module, including nested installs. */
export async function openPackageDocs(
  name: string,
  { from, ...options }: DiscoveryOptions & { from: URL | string },
) {
  const file = new URL(from)
  const path = fileURLToPath(file)
  const directory = file.pathname.endsWith("/") ? path : dirname(path)
  const result = await discoverDocumentation(directory, name, options)
  if (result.status !== "opened") return result
  return { status: result.status, docs: result }
}

async function openInstalled(
  name: string,
  find: (name: string) => Promise<Location | undefined>,
  options: DiscoveryOptions,
) {
  const installed = await find(name)
  if (!installed) return { status: "package-missing" as const, package: name }
  const software = { name, version: installed.manifest.version }
  if (installed.manifest.docsSdk === undefined)
    return { status: "declaration-missing" as const, software }
  const source = declaration(installed.manifest.docsSdk)
  const inventoryRevision = source.inventoryRevision
  let readBytes: (path: string) => Promise<Uint8Array>
  if (source.distribution === "remote") {
    const base = remoteBase(source.base)
    if (!(options.remoteBases ?? []).some((allowed) => remoteBase(allowed) === base))
      return { status: "remote-denied" as const, software, base }
    readBytes = async (path) => {
      const encoded = relativeArtifact(path).split("/").map(encodeURIComponent).join("/")
      const response = await fetch(new URL(inventoryRevision + "/" + encoded, base), {
        redirect: "error",
        credentials: "omit",
      })
      if (path === "artifacts.json" && (response.status === 404 || response.status === 410))
        throw new MissingPublication()
      if (!response.ok)
        throw new Error(`Missing remote documentation artifact ${path} (HTTP ${response.status}).`)
      return new Uint8Array(await response.arrayBuffer())
    }
  } else {
    const owner = source.distribution === "embedded" ? installed : await find(source.package)
    if (!owner) return { status: "sidecar-missing" as const, software }
    const release = await realpath(resolve(owner.directory, "docs", inventoryRevision)).catch(
      (error) => {
        if (missing(error)) return undefined
        throw error
      },
    )
    if (!release) return { status: "publication-missing" as const, software, inventoryRevision }
    const root = within(owner.directory, release)
    readBytes = async (path) => {
      try {
        return await readFile(within(root, await realpath(join(root, relativeArtifact(path)))))
      } catch (error) {
        if (path === "artifacts.json" && missing(error)) throw new MissingPublication()
        throw error
      }
    }
  }
  try {
    const module = await openDocumentModule(inventoryRevision, software, {
      readBytes,
      sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    })
    return module.status === "opened" ? { ...module, directory: installed.directory } : module
  } catch (error) {
    if (error instanceof MissingPublication)
      return { status: "publication-missing" as const, software, inventoryRevision }
    throw error
  }
}
