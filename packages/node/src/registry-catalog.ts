import { readFile, realpath } from "node:fs/promises"
import { dirname, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { DocsError } from "@docs-sdk-dev/core"
import { readRegistryCatalog } from "@docs-sdk-dev/core/sources"
import { findInstalledPackage, isSoftwarePackageName } from "@docs-sdk-dev/reader/node"

export interface RegistryLocation {
  package?: string
  registry?: string
}
const builtin = "@docs-sdk-dev/site"
const localPath = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[\w.-]+(?:\/[\w.-]+)*$/.test(value) &&
  value.split("/").every((part) => part !== "." && part !== "..")

async function resolveRegistry(
  root: string,
  input: RegistryLocation,
): Promise<{ directory: string; manifest: Record<string, unknown> } | undefined> {
  if (input.registry !== undefined) {
    if (
      input.package !== undefined ||
      !localPath(input.registry) ||
      !input.registry.endsWith(".json")
    )
      throw new DocsError(
        "DOCS_REGISTRY_RESOURCE",
        "Expected one project-relative registry JSON file.",
      )
    const base = await realpath(root)
    const file = await realpath(resolve(base, input.registry))
    if (!file.startsWith(base + sep))
      throw new DocsError("DOCS_REGISTRY_RESOURCE", "Registry manifest escapes the project.")
    const manifest = JSON.parse(await readFile(file, "utf8")) as Record<string, unknown> | null
    if (
      !manifest ||
      typeof manifest.name !== "string" ||
      !isSoftwarePackageName(manifest.name) ||
      typeof manifest.version !== "string" ||
      !manifest.version
    )
      throw new DocsError("DOCS_REGISTRY_RESOURCE", "Expected registry name and version.", {
        source: input.registry,
      })
    return { directory: dirname(file), manifest }
  }
  if (!input.package || !isSoftwarePackageName(input.package))
    throw new DocsError(
      "DOCS_REGISTRY_RESOURCE",
      "Expected an installed package and a lowercase resource name.",
    )
  const installed = await findInstalledPackage(root, input.package)
  return (
    installed ??
    (input.package === builtin
      ? await findInstalledPackage(dirname(fileURLToPath(import.meta.url)), builtin)
      : undefined)
  )
}

/** Locate an installed universal catalog without loading its package or the shadcn runtime. */
export async function installedUniversalCatalog(root: string, packageName: string) {
  const installed = await resolveRegistry(root, { package: packageName })
  const path: unknown = installed?.manifest.docsSdkRegistryFile
  if (path === undefined) return
  if (!installed || !localPath(path) || !path.endsWith(".json"))
    throw new DocsError(
      "DOCS_REGISTRY_RESOURCE",
      "Expected a package-relative Registry JSON file.",
      {
        source: packageName,
      },
    )
  return { directory: installed.directory, path }
}

/** Open the package-declared Docs SDK catalog. A package that declares only a universal Registry file has no entries here. */
export async function openRegistry(root: string, input: RegistryLocation) {
  const result = await resolveRegistry(root, input)
  const source = input.package ?? input.registry!
  if (!result)
    throw new DocsError("DOCS_REGISTRY_RESOURCE", "Missing registry package.", { source })
  const { manifest } = result
  const universalOnly =
    input.package !== undefined &&
    manifest.docsSdkRegistryFile !== undefined &&
    manifest.docsSdkRegistry === undefined &&
    manifest.docsSdkTemplates === undefined
  return {
    directory: result.directory,
    ...readRegistryCatalog(universalOnly ? { ...manifest, docsSdkRegistry: {} } : manifest, source),
  }
}

export async function listCatalog(root: string, input: RegistryLocation) {
  const universal =
    input.registry || (input.package && (await installedUniversalCatalog(root, input.package)))
      ? await (await import("./universal-registry.js")).openUniversalRegistry(root, input)
      : undefined
  if (universal) {
    const legacy = input.package && (await openRegistry(root, input))
    const entries = new Map<string, { name: string; kind: string; module?: string }>()
    if (legacy)
      for (const [name, item] of legacy.entries)
        entries.set(name, {
          name,
          kind: item.kind,
          ...("module" in item && item.module && { module: item.module }),
        })
    for (const { name, type } of universal.registry.items) entries.set(name, { name, kind: type })
    return {
      package: universal.registry.name,
      version: legacy ? legacy.version : universal.revision,
      entries: [...entries.values()].sort((a, b) => a.name.localeCompare(b.name)),
    }
  }
  const catalog = await openRegistry(root, input)
  return {
    package: catalog.name,
    version: catalog.version,
    entries: [...catalog.entries]
      .map(([name, item]) => ({
        name,
        kind: item.kind,
        ...("module" in item && item.module && { module: item.module }),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }
}
