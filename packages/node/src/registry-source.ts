import { lstat, readFile, realpath } from "node:fs/promises"
import { dirname, join, relative, resolve, sep } from "node:path"
import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { openRegistry } from "./registry-catalog.js"
import { digest } from "./digest.js"
import { applyRegistryCandidate } from "./template-registry.js"
import { registryActivationHeader } from "./snapshot-inputs.js"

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
  return { pkg, item, body, source }
}

async function destination(root: string, file: string) {
  const base = await realpath(root)
  const path = resolve(base, file)
  let importDirectory: string | undefined
  for (let directory = dirname(path); directory !== base; directory = dirname(directory)) {
    const stat = await lstat(directory).catch((error) => {
      if (error.code !== "ENOENT") throw error
    })
    if (stat && !stat.isDirectory())
      throw new DocsError("DOCS_WRITE_CONFLICT", "Resource directory is not a local directory.", {
        source: relative(base, directory),
      })
    if (stat) importDirectory ??= directory
  }
  const stat = await lstat(path).catch((error) => {
    if (error.code !== "ENOENT") throw error
  })
  if (stat && !stat.isFile())
    throw new DocsError("DOCS_WRITE_CONFLICT", "Resource target is not a regular file.", {
      source: file,
    })
  const before = stat ? await readFile(path, "utf8") : undefined
  return { before, importDirectory: importDirectory ?? base }
}

async function sourceCandidate(root: string, input: SourceResource) {
  const { pkg, item, body } = await readResource(root, input)
  const file = item.target
  const { before } = await destination(root, file)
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
    let marked: { [Key in keyof typeof pin]?: unknown } | null | undefined
    if (mark) {
      try {
        marked = JSON.parse(mark[1]!) as typeof marked
        previousSource = trailing ? before.slice(0, mark.index) : before.slice(mark[0].length)
      } catch {
        /* unmanaged */
      }
    }
    if (
      marked?.name !== pin.name ||
      marked.package !== pin.package ||
      marked.registry !== pin.registry ||
      previousSource === undefined ||
      marked.revision !== digest(previousSource)
    )
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "The target contains local edits or belongs to another resource.",
        { source: file },
      )
    previous = marked as typeof pin
  }
  const review = digest(canonicalJson([file, before ?? null, after, item.dependencies ?? []]))
  return {
    before,
    after,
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
  const { pkg, item, body, source } = await readResource(root, input, true)
  if (item.module) {
    if (!input.package)
      throw new DocsError(
        "DOCS_REGISTRY_RESOURCE",
        "Activate this public module with --package after installing it. For a checked-out registry, use copy mode.",
        { source: input.registry },
      )
    const specifier = item.module
    const { importDirectory } = await destination(root, item.target)
    const { build } = await import("esbuild")
    let entry: string | undefined
    await build({
      absWorkingDir: resolve(root),
      platform: "node",
      mainFields: ["main"],
      conditions: ["node-addons", "module-sync"],
      stdin: { contents: "" },
      write: false,
      logLevel: "silent",
      plugins: [
        {
          name: "registry-import",
          setup(plugin) {
            plugin.onStart(async () => {
              const result = await plugin.resolve(specifier, {
                kind: "import-statement",
                resolveDir: importDirectory,
              })
              if (!result.errors.length && result.path) entry = result.path
            })
          },
        },
      ],
    })
    if (!entry) {
      throw new DocsError(
        "DOCS_REGISTRY_RESOURCE",
        "The registry points to an unavailable import. Check the installed package's public exports.",
        { source: item.module },
      )
    }
    if ((await realpath(entry)) !== source)
      throw new DocsError(
        "DOCS_REGISTRY_RESOURCE",
        "The public module resolves to different bytes than the declared registry source.",
        { source: item.module },
      )
  }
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
    ...(item.module && { module: item.module }),
  }
  return { schemaVersion: 1, pin, pinDigest: digest(canonicalJson(pin)), reviewedSource: body }
}

type PackageBinding = Awaited<ReturnType<typeof packageBinding>>

function bindingText(binding: PackageBinding) {
  if (!binding.pin.module) return JSON.stringify(binding, null, 2) + "\n"
  const header = JSON.stringify(binding).replaceAll("*/", "*\\/")
  return `${registryActivationHeader}${header} */\nexport { default } from ${JSON.stringify(binding.pin.module)}\n`
}

type LooseBinding = {
  schemaVersion?: unknown
  pin?: { [Key in keyof PackageBinding["pin"]]?: unknown } | null
  pinDigest?: unknown
  reviewedSource?: unknown
} | null

function parseBinding(text: string, file: string): PackageBinding {
  const activation = text.startsWith(registryActivationHeader)
  const commentEnd = activation ? text.indexOf("*/", registryActivationHeader.length) : -1
  let binding: LooseBinding
  try {
    binding = JSON.parse(
      activation ? text.slice(registryActivationHeader.length, commentEnd) : text,
    ) as LooseBinding
  } catch {
    throw bindingError(file)
  }
  const pin = binding?.pin
  const activatedModule =
    activation &&
    /^\s*export\s*\{\s*default\s*\}\s*from\s*(['"])([^'"]+)\1\s*;?\s*$/.exec(
      text.slice(commentEnd + 2),
    )?.[2]
  if (
    binding?.schemaVersion !== 1 ||
    pin?.mode !== "package" ||
    typeof pin.package !== "string" ||
    typeof pin.name !== "string" ||
    (activation
      ? pin.kind !== "extension" ||
        !pin.module ||
        pin.target !== file ||
        activatedModule !== pin.module
      : !!pin.module || packageBindingPath(pin.package, pin.name) !== file) ||
    typeof binding.reviewedSource !== "string" ||
    binding.pinDigest !== digest(canonicalJson(pin)) ||
    pin.revision !== digest(binding.reviewedSource)
  )
    throw bindingError(file)
  return binding as PackageBinding
}

async function packageCandidate(root: string, input: SourceResource) {
  const binding = await packageBinding(root, input)
  const { pin, reviewedSource } = binding
  const file = pin.module ? pin.target : packageBindingPath(pin.package, pin.name)
  const { before } = await destination(root, file)
  const after = bindingText(binding)
  let previous
  if (before !== undefined) {
    try {
      previous = parseBinding(before, file)
      if (
        previous.pin.registry !== pin.registry ||
        previous.pin.package !== pin.package ||
        previous.pin.name !== pin.name
      )
        throw bindingError(file)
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
    ).catch((error: unknown) => {
      if (binding.pin.module) throw bindingError(file)
      throw error
    })
    if (current.pinDigest !== binding.pinDigest) throw bindingError(file)
  }
}
