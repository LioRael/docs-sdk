import { lstat, readFile, realpath } from "node:fs/promises"
import { dirname, join } from "node:path"
import { canonicalJson, DocsError, type PackageSource } from "@docs-sdk-dev/core"
import { record } from "@docs-sdk-dev/reader/content-schema"
import { openRegistry } from "./registry-catalog.js"
import { dataTemplate } from "./data-template.js"
import { digest } from "./digest.js"
import { withSourceLock } from "./source-write.js"
import { writeRefactor } from "./refactor-write.js"

type CatalogEntry = { package?: string; registry?: string; name: string; mode: "copy" | "package" }
export type RegistryInput = CatalogEntry | { source: PackageSource; mode: CatalogEntry["mode"] }
type Pin = CatalogEntry & {
  package: string
  dependencies?: string[]
  version: string
  revision: string
}
const conflict = (source: string) =>
  new DocsError(
    "DOCS_WRITE_CONFLICT",
    "This template has local changes or belongs to a different package.",
    { source },
  )

export async function listRegistry(root: string, name: string) {
  const catalog = await openRegistry(root, { package: name })
  return {
    package: name,
    version: catalog.version,
    templates: [...catalog.entries]
      .filter(([, item]) => item.kind === "template")
      .map(([id]) => id)
      .sort(),
  }
}

async function lookup(root: string, input: CatalogEntry, version?: string) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(input.name))
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Expected a lowercase template name.")
  const catalog = await openRegistry(
    root,
    input.registry ? { registry: input.registry } : { package: input.package },
  )
  if (
    (version !== undefined && version !== catalog.version) ||
    (input.package && input.package !== catalog.name)
  )
    throw new DocsError(
      "DOCS_SOURCE_REFERENCE",
      "Installed template package differs from the requested version or owner.",
      { source: input.package },
    )
  const item = catalog.entries.get(input.name)
  if (item?.kind !== "template")
    throw new DocsError(
      "DOCS_TEMPLATE_INVALID_CONFIG",
      "The registry does not declare this template.",
      { source: input.package ?? input.registry },
    )
  const definition = item.definition
  const bytes = canonicalJson(definition)
  const template = dataTemplate(bytes, catalog.name + "#" + input.name)
  const pin: Pin = {
    package: catalog.name,
    ...(item.dependencies && { dependencies: item.dependencies }),
    ...(input.registry && { registry: input.registry }),
    name: input.name,
    mode: input.mode,
    version: catalog.version,
    revision: digest(bytes),
  }
  return { pin, definition, template }
}

export async function loadRegistryTemplate(root: string, bytes: string, source: string) {
  let data: unknown
  try {
    data = JSON.parse(bytes)
  } catch {
    return dataTemplate(bytes, source)
  }
  if (!record(data) || !data.registry) return dataTemplate(bytes, source)
  const pin: { [Key in keyof Pin]?: unknown } = record(data.registry) ? data.registry : {}
  if (pin.mode === "copy") return dataTemplate(JSON.stringify(data.definition), source)
  if (pin.mode !== "package")
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Expected copy or package mode.", {
      source,
    })
  if (
    typeof pin.name !== "string" ||
    (pin.package !== undefined && typeof pin.package !== "string") ||
    (pin.registry !== undefined && typeof pin.registry !== "string")
  )
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Expected a registry template pin.", {
      source,
    })
  const current = await lookup(root, {
    name: pin.name,
    mode: pin.mode,
    ...(pin.package !== undefined && { package: pin.package }),
    ...(pin.registry !== undefined && { registry: pin.registry }),
  })
  if (
    current.pin.version !== pin.version ||
    current.pin.revision !== pin.revision ||
    canonicalJson(current.pin.dependencies ?? []) !== canonicalJson(pin.dependencies ?? [])
  )
    throw new DocsError(
      "DOCS_TEMPLATE_INVALID_CONFIG",
      "Installed template differs from its pin. Preview the registry upgrade.",
      { source },
      [
        {
          title: "Preview the installed template upgrade",
          operation: "template.registry.preview",
          version: 1,
          input: {
            ...(pin.registry ? { registry: pin.registry } : { package: pin.package }),
            name: pin.name,
            mode: pin.mode,
          },
          source,
          sourceRevision: digest(bytes),
        },
      ],
    )
  return {
    ...dataTemplate(canonicalJson(current.definition), source),
    revision: current.pin.revision,
  }
}

async function candidate(root: string, request: RegistryInput) {
  const input =
    "source" in request
      ? { package: request.source.package, name: request.source.export, mode: request.mode }
      : request
  const { definition, pin, template } = await lookup(
    root,
    input,
    "source" in request ? request.source.version : undefined,
  )
  const file = "content/templates/" + input.name + ".template.json"
  const path = join(await realpath(root), file)
  for (const part of [dirname(dirname(path)), dirname(path), path]) {
    const stat = await lstat(part).catch((error) => {
      if (error.code !== "ENOENT") throw error
    })
    if (stat && (part === path ? !stat.isFile() : !stat.isDirectory())) throw conflict(file)
  }
  const before = await readFile(path, "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error
    return undefined
  })
  let previous: { registry: Record<string, unknown>; definition: unknown } | undefined
  if (before !== undefined) {
    let data: unknown
    try {
      data = JSON.parse(before)
    } catch {
      throw conflict(file)
    }
    if (!record(data) || !record(data.registry)) throw conflict(file)
    const { registry, definition: installed } = data
    if (
      registry.package !== pin.package ||
      registry.name !== pin.name ||
      registry.registry !== pin.registry ||
      installed === undefined ||
      digest(canonicalJson(installed)) !== registry.revision
    )
      throw conflict(file)
    previous = { registry, definition: installed }
  }
  const after = JSON.stringify({ registry: pin, definition }, null, 2) + "\n"
  const review = digest(canonicalJson([file, before ?? null, after]))
  return {
    before,
    after,
    report: {
      file,
      review,
      pin,
      ...(pin.dependencies && { dependencies: pin.dependencies }),
      definition,
      sections: template.sections.map((s) => s.id),
      ...(previous && { previous: previous.registry, previousDefinition: previous.definition }),
      status: before === after ? "current" : before === undefined ? "new" : "upgrade",
    },
  }
}

export async function previewRegistry(root: string, input: RegistryInput) {
  return (await candidate(root, input)).report
}
export function applyRegistry(root: string, input: RegistryInput & { review: string }) {
  return applyRegistryCandidate(root, input.review, () => candidate(root, input))
}

export function applyRegistryCandidate<R extends { file: string; review: string; status: string }>(
  root: string,
  review: string,
  candidate: () => Promise<{ before?: string; after: string; report: R }>,
) {
  return withSourceLock(root, async () => {
    const { before, after, report } = await candidate()
    if (report.status === "current") return report
    if (review !== report.review)
      throw new DocsError(
        "DOCS_PLAN_STALE",
        "Registry preview changed. Review the current candidate.",
        { source: report.file },
      )
    await writeRefactor(
      root,
      {
        review,
        snapshot: before === undefined ? digest("") : digest(before),
        operation: "registry.install",
        files: [{ file: report.file, before: before ?? null, after }],
      },
      false,
      { scope: "registry", resumePending: true },
    )
    return report
  })
}
