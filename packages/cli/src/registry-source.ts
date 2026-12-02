import { lstat, readFile, realpath } from "node:fs/promises"
import { dirname, join, relative, resolve, sep } from "node:path"
import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { openRegistry } from "./registry-catalog.js"
import { digest } from "./project.js"
import { applyRegistryCandidate } from "./template-registry.js"

export interface SourceResource { package?: string; registry?: string; name: string }
async function sourceCandidate(root: string, input: SourceResource) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(input.name)) throw new DocsError("DOCS_REGISTRY_RESOURCE", "Expected a lowercase resource name.")
  const pkg = await openRegistry(root, input)
  const item = pkg.entries.get(input.name)
  if (item?.kind !== "source")
    throw new DocsError("DOCS_REGISTRY_RESOURCE", "Expected a declared source resource with a local site target.", { source: input.package ?? input.registry })
  const source = await realpath(join(pkg.directory, item.source))
  if (!source.startsWith(pkg.directory + sep))
    throw new DocsError("DOCS_REGISTRY_RESOURCE", "Resource source escapes its package.", { source: item.source })
  const body = new TextDecoder("utf-8", { fatal: true }).decode(await readFile(source))
  const base = await realpath(root)
  const file = item.target, path = resolve(base, file)
  for (let directory = dirname(path); directory !== base; directory = dirname(directory)) {
    const stat = await lstat(directory).catch(error => { if (error.code !== "ENOENT") throw error })
    if (stat && !stat.isDirectory()) throw new DocsError("DOCS_WRITE_CONFLICT", "Resource directory is not a local directory.", { source: relative(base, directory) })
  }
  const stat = await lstat(path).catch(error => { if (error.code !== "ENOENT") throw error })
  if (stat && !stat.isFile()) throw new DocsError("DOCS_WRITE_CONFLICT", "Resource target is not a regular file.", { source: file })
  const before = stat ? await readFile(path, "utf8") : undefined
  const pin = { package: pkg.name, ...(input.registry && { registry: input.registry }), name: input.name, version: pkg.version, revision: digest(body) }
  // The first line travels with copied source. The body remains ordinary, editable TypeScript or CSS.
  const after = "/* docs-sdk " + canonicalJson(pin).replaceAll("*/", "*\\/") + " */\n" + body
  let previous: typeof pin | undefined, previousSource: string | undefined
  if (before !== undefined) {
    const header = /^\/\* docs-sdk (.+) \*\/\n/.exec(before)
    if (header) {
      try { previous = JSON.parse(header[1]!); previousSource = before.slice(header[0].length) } catch { /* unmanaged */ }
    }
    if (previous?.name !== pin.name || previous.package !== pin.package || previous.registry !== pin.registry || previousSource === undefined || previous.revision !== digest(previousSource))
      throw new DocsError("DOCS_WRITE_CONFLICT", "The target contains local edits or belongs to another resource.", { source: file })
  }
  const review = digest(canonicalJson([file, before ?? null, after, item.dependencies ?? []]))
  return { before, after, path, report: { file, review, pin, dependencies: item.dependencies ?? [], source: body,
    ...(previous && { previous, previousSource }), status: before === after ? "current" : before === undefined ? "new" : "upgrade" } }
}

export async function previewSourceResource(root: string, input: SourceResource) {
  return (await sourceCandidate(root, input)).report
}
export function applySourceResource(root: string, input: SourceResource & { review: string }) {
  return applyRegistryCandidate(root, input.review, () => sourceCandidate(root, input))
}
