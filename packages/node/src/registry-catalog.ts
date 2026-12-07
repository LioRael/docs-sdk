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

async function resolveRegistry(root: string, input: RegistryLocation) {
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
    const manifest = JSON.parse(await readFile(file, "utf8"))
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

export async function openRegistry(root: string, input: RegistryLocation) {
  const result = await resolveRegistry(root, input)
  const source = input.package ?? input.registry!
  if (!result)
    throw new DocsError("DOCS_REGISTRY_RESOURCE", "Missing registry package.", { source })
  return { directory: result.directory, ...readRegistryCatalog(result.manifest, source) }
}

export async function listCatalog(root: string, input: RegistryLocation) {
  if (input.registry) {
    const { openUniversalRegistry } = await import("./universal-registry.js")
    const universal = await openUniversalRegistry(root, input.registry)
    if (universal)
      return {
        package: universal.registry.name,
        version: universal.revision,
        entries: universal.registry.items
          .map(({ name, type }) => ({ name, kind: type }))
          .sort((a, b) => a.name.localeCompare(b.name)),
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
