import { lstat, readFile, realpath } from "node:fs/promises"
import { dirname, join, relative, resolve, sep } from "node:path"
import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { openRegistry } from "./registry-catalog.js"
import { digest } from "./project.js"
import { applyRegistryCandidate } from "./template-registry.js"

export interface SourceResource {
  package?: string
  registry?: string
  name: string
}
async function readResource(root: string, input: SourceResource, preserveBom = false) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(input.name))
    throw new DocsError("DOCS_REGISTRY_RESOURCE", "Expected a lowercase resource name.")
  const pkg = await openRegistry(root, input)
  const item = pkg.entries.get(input.name)
  if (!item || item.kind === "template")
    throw new DocsError(
      "DOCS_REGISTRY_RESOURCE",
      "Expected a declared source resource with a local resource target.",
      { source: input.package ?? input.registry },
    )
  const source = await realpath(join(pkg.directory, item.source))
  if (!source.startsWith(pkg.directory + sep))
    throw new DocsError("DOCS_REGISTRY_RESOURCE", "Resource source escapes its package.", {
      source: item.source,
    })
  const body = new TextDecoder("utf-8", { fatal: true, ignoreBOM: preserveBom }).decode(
    await readFile(source),
  )
  return { pkg, item, body }
}

async function destination(root: string, file: string) {
  const base = await realpath(root)
  const path = resolve(base, file)
  for (let directory = dirname(path); directory !== base; directory = dirname(directory)) {
    const stat = await lstat(directory).catch((error) => {
      if (error.code !== "ENOENT") throw error
    })
    if (stat && !stat.isDirectory())
      throw new DocsError("DOCS_WRITE_CONFLICT", "Resource directory is not a local directory.", {
        source: relative(base, directory),
      })
  }
  const stat = await lstat(path).catch((error) => {
    if (error.code !== "ENOENT") throw error
  })
  if (stat && !stat.isFile())
    throw new DocsError("DOCS_WRITE_CONFLICT", "Resource target is not a regular file.", {
      source: file,
    })
  const before = stat ? await readFile(path, "utf8") : undefined
  return { before, path }
}

async function sourceCandidate(root: string, input: SourceResource) {
  const { pkg, item, body } = await readResource(root, input)
  const file = item.target
  const { before, path } = await destination(root, file)
  const pin = {
    package: pkg.name,
    ...(input.registry && { registry: input.registry }),
    name: input.name,
    version: pkg.version,
    revision: digest(body),
  }
  // Preserve Markdown frontmatter and SFC structure. These formats accept a trailing HTML comment.
  const trailing = /\.(?:md|vue|svelte)$/.test(file)
  const metadata = canonicalJson(pin)
  const after = trailing
    ? body + "\n<!-- docs-sdk " + metadata + " -->\n"
    : "/* docs-sdk " + metadata.replaceAll("*/", "*\\/") + " */\n" + body
  let previous: typeof pin | undefined, previousSource: string | undefined
  if (before !== undefined) {
    const mark = trailing
      ? /\n<!-- docs-sdk ([^\n]+) -->\n$/.exec(before)
      : /^\/\* docs-sdk (.+) \*\/\n/.exec(before)
    if (mark) {
      try {
        previous = JSON.parse(mark[1]!)
        previousSource = trailing ? before.slice(0, mark.index) : before.slice(mark[0].length)
      } catch {
        /* unmanaged */
      }
    }
    if (
      previous?.name !== pin.name ||
      previous.package !== pin.package ||
      previous.registry !== pin.registry ||
      previousSource === undefined ||
      previous.revision !== digest(previousSource)
    )
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "The target contains local edits or belongs to another resource.",
        { source: file },
      )
  }
  const review = digest(canonicalJson([file, before ?? null, after, item.dependencies ?? []]))
  return {
    before,
    after,
    path,
    report: {
      file,
      review,
      pin,
      dependencies: item.dependencies ?? [],
      source: body,
      ...(previous && { previous, previousSource }),
      status: before === after ? "current" : before === undefined ? "new" : "upgrade",
    },
  }
}

export async function previewSourceResource(root: string, input: SourceResource) {
  return (await sourceCandidate(root, input)).report
}
export function applySourceResource(root: string, input: SourceResource & { review: string }) {
  return applyRegistryCandidate(root, input.review, () => sourceCandidate(root, input))
}

const packageBindingPath = (owner: string, name: string) =>
  "content/.docs-sdk-registry/" + owner + "/" + name + ".package.json"
const bindingError = (file: string) =>
  new DocsError(
    "DOCS_REGISTRY_PIN",
    "The package registry binding changed. Review the installed resource before building.",
    { source: file },
  )

async function packageBinding(root: string, input: SourceResource) {
  const { pkg, item, body } = await readResource(root, input, true)
  const pin = {
    package: pkg.name,
    ...(input.registry && { registry: input.registry }),
    name: input.name,
    kind: item.kind,
    mode: "package",
    source: item.source,
    target: item.target,
    version: pkg.version,
    revision: digest(body),
    dependencies: item.dependencies ?? [],
  }
  return { schemaVersion: 1, pin, pinDigest: digest(canonicalJson(pin)), reviewedSource: body }
}

function parseBinding(text: string, file: string): Awaited<ReturnType<typeof packageBinding>> {
  let binding
  try {
    binding = JSON.parse(text)
  } catch {
    throw bindingError(file)
  }
  const pin = binding?.pin
  if (
    binding?.schemaVersion !== 1 ||
    pin?.mode !== "package" ||
    typeof pin.package !== "string" ||
    typeof pin.name !== "string" ||
    packageBindingPath(pin.package, pin.name) !== file ||
    typeof binding.reviewedSource !== "string" ||
    binding.pinDigest !== digest(canonicalJson(pin)) ||
    pin.revision !== digest(binding.reviewedSource)
  )
    throw bindingError(file)
  return binding
}

async function packageCandidate(root: string, input: SourceResource) {
  const binding = await packageBinding(root, input)
  const { pin, reviewedSource } = binding
  const file = packageBindingPath(pin.package, pin.name)
  const { before, path } = await destination(root, file)
  const after = JSON.stringify(binding, null, 2) + "\n"
  let previous
  if (before !== undefined) {
    try {
      previous = parseBinding(before, file)
      if (previous.pin.registry !== pin.registry) throw bindingError(file)
    } catch {
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "The registry binding contains local edits or belongs to another resource.",
        { source: file },
      )
    }
  }
  const review = digest(canonicalJson([file, before ?? null, after]))
  return {
    before,
    after,
    path,
    report: {
      file,
      review,
      pin,
      dependencies: pin.dependencies,
      source: reviewedSource,
      ...(previous && { previous: previous.pin, previousSource: previous.reviewedSource }),
      status: before === after ? "current" : before === undefined ? "new" : "upgrade",
    },
  }
}

export async function installPackageResource(root: string, input: SourceResource, review?: string) {
  return review
    ? applyRegistryCandidate(root, review, () => packageCandidate(root, input))
    : (await packageCandidate(root, input)).report
}

/** Check the installed resource before the host imports it from its package. */
export async function checkPackageBindings(root: string, files: ReadonlyMap<string, string>) {
  for (const [file, captured] of files) {
    const binding = parseBinding(captured, file)
    const { name, registry, package: owner } = binding.pin
    const current = await packageBinding(
      root,
      registry ? { registry, name } : { package: owner, name },
    )
    if (current.pinDigest !== binding.pinDigest) throw bindingError(file)
  }
}
