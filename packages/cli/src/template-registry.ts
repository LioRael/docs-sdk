import { lstat, mkdir, readFile, realpath } from "node:fs/promises"
import { dirname, join } from "node:path"
import { canonicalJson, DocsError, type PackageSource } from "@docs-sdk-dev/core"
import { findInstalledPackage, isSoftwarePackageName } from "@docs-sdk-dev/reader/node"
import { dataTemplate } from "./data-template.js"
import { digest } from "./project.js"
import { createSource, replaceSource, withSourceLock } from "./source-write.js"

type CatalogEntry = { package: string; name: string; mode: "copy" | "package" }
export type RegistryInput = CatalogEntry | { source: PackageSource; mode: CatalogEntry["mode"] }
type Pin = CatalogEntry & { version: string; revision: string }
const conflict = (source: string) => new DocsError("DOCS_WRITE_CONFLICT", "This template has local changes or belongs to a different package.", { source })

async function catalogOf(root: string, name: string) {
  if (!isSoftwarePackageName(name)) throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Expected an npm package name.")
  const location = await findInstalledPackage(root, name)
  const catalog = (location?.manifest as { docsSdkTemplates?: Record<string, unknown> } | undefined)?.docsSdkTemplates
  if (!location || !catalog || typeof catalog !== "object" || Array.isArray(catalog))
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Expected an installed package with a docsSdkTemplates catalog.", { source: name })
  return { location, catalog }
}

export async function listRegistry(root: string, name: string) {
  const { location, catalog } = await catalogOf(root, name)
  return { package: name, version: location.manifest.version, templates: Object.keys(catalog).sort() }
}

async function lookup(root: string, input: CatalogEntry, version?: string) {
  if (typeof input.package !== "string" || !isSoftwarePackageName(input.package) || !/^[a-z0-9][a-z0-9-]*$/.test(input.name))
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Expected a package name and a lowercase template name.")
  const { location, catalog } = await catalogOf(root, input.package)
  if (version !== undefined && version !== location.manifest.version)
    throw new DocsError("DOCS_SOURCE_REFERENCE", "Installed template package differs from the requested version.", { source: input.package })
  if (!Object.hasOwn(catalog, input.name))
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "The installed package does not declare this template.", { source: input.package })
  const definition = catalog[input.name]
  const bytes = canonicalJson(definition)
  const template = dataTemplate(bytes, input.package + "#" + input.name)
  const pin: Pin = { package: input.package, name: input.name, mode: input.mode, version: location.manifest.version, revision: digest(bytes) }
  return { pin, definition, template }
}

export async function loadRegistryTemplate(root: string, bytes: string, source: string) {
  let record
  try { record = JSON.parse(bytes) } catch { return dataTemplate(bytes, source) }
  if (!record?.registry) return dataTemplate(bytes, source)
  const pin: Pin = record.registry
  if (pin.mode === "copy") return dataTemplate(JSON.stringify(record.definition), source)
  if (pin.mode !== "package") throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Expected copy or package mode.", { source })
  const current = await lookup(root, pin)
  if (current.pin.version !== pin.version || current.pin.revision !== pin.revision)
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Installed template differs from its pin. Preview the registry upgrade.", { source },
      [{ title: "Preview the installed template upgrade", operation: "template.registry.preview", version: 1,
        input: { package: pin.package, name: pin.name, mode: pin.mode }, source, sourceRevision: digest(bytes) }])
  return { ...dataTemplate(canonicalJson(current.definition), source), revision: pin.revision }
}

async function candidate(root: string, request: RegistryInput) {
  const input = "source" in request ? { package: request.source.package, name: request.source.export, mode: request.mode } : request
  const { definition, pin, template } = await lookup(root, input, "source" in request ? request.source.version : undefined)
  const file = "content/templates/" + input.name + ".template.json"
  const path = join(await realpath(root), file)
  for (const part of [dirname(dirname(path)), dirname(path), path]) {
    const stat = await lstat(part).catch(error => { if (error.code !== "ENOENT") throw error })
    if (stat && (part === path ? !stat.isFile() : !stat.isDirectory())) throw conflict(file)
  }
  const before = await readFile(path, "utf8").catch(error => { if (error.code !== "ENOENT") throw error; return undefined })
  let previous
  if (before !== undefined) {
    try { previous = JSON.parse(before) } catch { throw conflict(file) }
    if (previous?.registry?.package !== pin.package || previous.registry.name !== pin.name
      || (previous.definition === undefined || digest(canonicalJson(previous.definition)) !== previous.registry.revision))
      throw conflict(file)
  }
  const after = JSON.stringify({ registry: pin, definition }, null, 2) + "\n"
  const review = digest(canonicalJson([file, before ?? null, after]))
  return { before, after, path, report: { file, review, pin, definition, sections: template.sections.map(s => s.id),
    ...(previous && { previous: previous.registry, previousDefinition: previous.definition }), status: before === after ? "current" : before === undefined ? "new" : "upgrade" } }
}

export async function previewRegistry(root: string, input: RegistryInput) {
  return (await candidate(root, input)).report
}
export function applyRegistry(root: string, input: RegistryInput & { review: string }) {
  return applyRegistryCandidate(root, input.review, () => candidate(root, input))
}

export function applyRegistryCandidate<R extends { file: string; review: string; status: string }>(root: string, review: string,
  candidate: () => Promise<{ before?: string; after: string; path: string; report: R }>) {
  return withSourceLock(root, async () => {
    const { before, after, path, report } = await candidate()
    if (report.status === "current") return report
    if (review !== report.review) throw new DocsError("DOCS_PLAN_STALE", "Registry preview changed. Review the current candidate.", { source: report.file })
    if (before !== undefined) await replaceSource(path, report.file, digest(before), after)
    else {
      await mkdir(dirname(path), { recursive: true })
      await createSource(path, after)
    }
    return report
  })
}
