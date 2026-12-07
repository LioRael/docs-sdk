import { installedUniversalCatalog, type RegistryLocation } from "./registry-catalog.js"
import { lstat, readFile, realpath } from "node:fs/promises"
import type { RegistryItem } from "@shadcn/registry/schema"
import { dirname, resolve, sep } from "node:path"
import { canonicalJson, DocsError, isSourceAssetPath } from "@docs-sdk-dev/core"
import { record } from "@docs-sdk-dev/reader/content-schema"
import {
  currentRefactorBytes,
  readRefactorJournal,
  writeRefactor,
  type RefactorFile,
} from "./refactor-write.js"
import { digest } from "./digest.js"
import { withSourceLock } from "./source-write.js"

const schema = "https://ui.shadcn.com/schema/registry.json"
const itemName = /^[a-z0-9][a-z0-9-]*$/
const invalid = (source: string, description: string) =>
  new DocsError("DOCS_REGISTRY_RESOURCE", description, { source })

/** Read a published shadcn Registry artifact with a bounded response and no implicit redirects. */
async function remoteJson(url: URL) {
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {
    throw invalid(url.href, "Could not read the published Registry.")
  })
  if (!response.ok || !response.body)
    throw invalid(url.href, "The Registry returned HTTP " + response.status + ".")
  const parts: Uint8Array[] = []
  let bytes = 0
  try {
    for await (const part of response.body) {
      bytes += part.length
      if (bytes > 8 * 1024 * 1024) throw invalid(url.href, "The Registry artifact is too large.")
      parts.push(part)
    }
  } catch (error) {
    if (error instanceof DocsError) throw error
    throw invalid(url.href, "The Registry response ended before its bytes were available.")
  }
  const payload = Buffer.concat(parts)
  try {
    return {
      value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(payload)) as unknown,
      revision: digest(payload),
    }
  } catch {
    throw invalid(url.href, "Expected a UTF-8 Registry JSON artifact.")
  }
}

function validateRegistryNames(items: readonly { name: string }[], filename: string) {
  const names = new Set<string>()
  for (const item of items) {
    if (!itemName.test(item.name) || names.has(item.name))
      throw invalid(filename, "Use unique, lowercase Registry item names.")
    names.add(item.name)
  }
}

async function openPublishedRegistry(root: string, filename: string) {
  const origin = URL.parse(filename)
  if (
    !origin ||
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    !origin.pathname.endsWith("/registry.json")
  )
    throw invalid(filename, "Expected an HTTPS Registry catalog ending in /registry.json.")
  const catalog = await remoteJson(origin)
  const { registrySchema } = await import("@shadcn/registry/schema")
  const registry = registrySchema.safeParse(catalog.value)
  if (
    !registry.success ||
    !record(catalog.value) ||
    catalog.value.$schema !== schema ||
    catalog.value.include !== undefined
  )
    throw invalid(
      filename,
      "Expected one published universal Registry catalog with explicit items.",
    )
  validateRegistryNames(registry.data.items, filename)
  return {
    registry: registry.data,
    directory: await realpath(root),
    filename,
    revision: catalog.revision,
    origin,
  }
}

export async function openUniversalRegistry(root: string, input: RegistryLocation) {
  const { registry, package: packageName } = input
  if (registry !== undefined && packageName !== undefined)
    throw invalid(registry, "Select either a Registry URL or an installed package.")
  if (registry && /^https?:\/\//i.test(registry)) return openPublishedRegistry(root, registry)
  const installed = packageName && (await installedUniversalCatalog(root, packageName))
  const filename = installed ? installed.path : registry
  if (!filename || !filename.endsWith(".json") || !isSourceAssetPath(filename)) return
  const directory = await realpath(root)
  const catalogRoot = installed ? await realpath(installed.directory) : directory
  const path = await realpath(resolve(catalogRoot, filename))
  if (!path.startsWith(catalogRoot + sep))
    throw invalid(filename, "Registry manifest escapes its owner.")
  const text = await readFile(path, "utf8")
  const declaration: unknown = JSON.parse(text)
  if (!record(declaration) || declaration.$schema !== schema) {
    if (!installed) return
    throw invalid(packageName!, "Expected a shadcn Registry catalog.")
  }
  if (declaration.include !== undefined)
    throw invalid(filename, "Use one local Registry file with explicit items.")
  const { loadRegistry } = await import("@shadcn/registry")
  const catalog = await loadRegistry({ cwd: dirname(path), registryFile: path })
  validateRegistryNames(catalog.items, filename)
  return {
    registry: catalog,
    directory,
    path,
    revision: digest(text),
    filename: packageName ? packageName + "/" + filename : filename,
    ...(installed && { packageCatalog: true }),
  }
}

export async function installUniversalItem(
  root: string,
  input: RegistryLocation & { name: string; mode?: "copy" | "package" },
  review?: string,
) {
  const opened = await openUniversalRegistry(root, input)
  if (!opened) return
  if ("packageCatalog" in opened && !opened.registry.items.some(({ name }) => name === input.name))
    return
  const { directory, filename, registry, revision } = opened
  const path = "path" in opened ? opened.path : undefined
  const origin = "origin" in opened ? opened.origin : undefined
  if (input.mode === "package")
    throw invalid(
      filename,
      "Install an executable extension with npm and import its public module.",
    )
  const entries = new Map(registry.items.map((item) => [item.name, item]))
  const contents = new Map<string, string>()
  const sources = new Map<string, string>()
  const remoteItems = new Map<string, string>()
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const registryDirectory = path && dirname(path)
  async function collect(name: string, address?: URL) {
    const catalogAddress = origin && new URL(name + ".json", origin)
    const url = address ?? catalogAddress
    const key = address && address.href !== catalogAddress?.href ? address.href : name
    if (visited.has(key)) return
    const declaration = key === name ? entries.get(name) : undefined
    if (
      (key === name && !declaration) ||
      visiting.has(key) ||
      visiting.size >= 32 ||
      visited.size + visiting.size >= 512
    )
      throw invalid(filename, "Missing, cyclic, or excessive Registry dependencies at " + key + ".")
    let item: RegistryItem
    if (url) {
      const remote = await remoteJson(url)
      const { registryItemSchema } = await import("@shadcn/registry/schema")
      const parsed = registryItemSchema.safeParse(remote.value)
      if (
        !parsed.success ||
        parsed.data.name !== name ||
        (declaration && parsed.data.type !== declaration.type)
      )
        throw invalid(
          url.href,
          "The published item does not match its address or catalog entry: " + name + ".",
        )
      item = parsed.data
      remoteItems.set(key, remote.revision)
    } else item = declaration!
    if (
      (item.type !== "registry:item" && item.type !== "registry:file") ||
      item.dependencies?.length ||
      item.devDependencies?.length ||
      item.extends ||
      item.css ||
      item.cssVars ||
      item.tailwind ||
      item.envVars
    )
      throw invalid(
        filename,
        "The item must declare copy-only universal files. Install software dependencies in the project separately.",
      )
    visiting.add(key)
    for (const dependency of item.registryDependencies ?? []) {
      if (itemName.test(dependency)) {
        await collect(dependency)
        continue
      }
      const address = URL.parse(dependency)
      const name = address?.pathname
        .split("/")
        .at(-1)
        ?.match(/^([a-z0-9][a-z0-9-]*)\.json$/)?.[1]
      if (
        !origin ||
        !address ||
        address.protocol !== "https:" ||
        address.origin !== origin.origin ||
        address.username ||
        address.password ||
        address.search ||
        address.hash ||
        !name
      )
        throw invalid(filename, "Expected a Registry item name or a same-origin HTTPS item URL.")
      await collect(name, address)
    }
    const expected = new Map<string, string>()
    for (const file of item.files ?? []) {
      if (
        (file.type !== "registry:file" && file.type !== "registry:item") ||
        !isSourceAssetPath(file.path) ||
        !file.target ||
        !isSourceAssetPath(file.target)
      )
        throw invalid(
          filename,
          "Every Registry file needs a relative source and an explicit project target.",
        )
      if (expected.has(file.target))
        throw invalid(filename, "An item declares the same target twice: " + file.target)
      if (origin) {
        if (typeof file.content !== "string")
          throw invalid(file.path, "Published Registry items must include each file's content.")
        expected.set(file.target, file.content)
        continue
      }
      const source = resolve(registryDirectory!, file.path)
      if ((await realpath(source)) !== source || !(await lstat(source)).isFile())
        throw invalid(
          filename,
          "Registry source files must be regular files inside the registry directory.",
        )
      const bytes = await readFile(source)
      const content = bytes.toString("utf8")
      if (!Buffer.from(content).equals(bytes))
        throw invalid(file.path, "Registry copy requires a UTF-8 source file.")
      sources.set(source, digest(bytes))
      expected.set(file.target, content)
    }
    if (!origin) {
      const { loadRegistryItem } = await import("@shadcn/registry")
      const materialized = await loadRegistryItem(name, {
        cwd: registryDirectory,
        registryFile: path,
      })
      const unchecked = new Map(expected)
      for (const { target, content } of materialized.files ?? []) {
        if (!target || typeof content !== "string" || unchecked.get(target) !== content)
          throw invalid(filename, "Registry loader did not return the reviewed source bytes.")
        unchecked.delete(target)
      }
      if (unchecked.size)
        throw invalid(filename, "Registry loader did not return every reviewed source file.")
    }
    for (const [target, content] of expected) {
      const previous = contents.get(target)
      if (previous !== undefined && previous !== content)
        throw invalid(
          filename,
          "Multiple Registry items produce different bytes for " + target + ".",
        )
      contents.set(target, content)
    }
    visiting.delete(key)
    visited.add(key)
  }
  await collect(input.name)
  if (!contents.size) throw invalid(filename, "This Registry item supplies no files.")
  async function edits() {
    const files: RefactorFile[] = []
    for (const [file, after] of [...contents].sort(([a], [b]) => a.localeCompare(b)))
      files.push({ file, before: await currentRefactorBytes(directory, file, "registry"), after })
    return files
  }
  const materialRevision = origin
    ? digest(canonicalJson([revision, [...remoteItems].sort(([a], [b]) => a.localeCompare(b))]))
    : revision
  const hash = (files: readonly RefactorFile[]) =>
    digest(canonicalJson([filename, materialRevision, input.name, files]))
  const pin = {
    registry: filename,
    package: registry.name,
    revision: materialRevision,
    name: input.name,
    mode: "copy",
  }
  const file = [...contents.keys()][0]!
  if (!review) {
    const files = await edits()
    return {
      file,
      files: files.map(({ file, before, after }) => ({ file, before, after })),
      review: hash(files),
      pin,
      status: files.every(({ before, after }) => before === after)
        ? "current"
        : files.some(({ before }) => before !== null)
          ? "upgrade"
          : "new",
    }
  }
  return withSourceLock(directory, async () => {
    if (path && digest(await readFile(path)) !== revision)
      throw invalid(filename, "Registry changed before apply. Review the new bytes.")
    for (const [source, expected] of sources)
      if (
        (await realpath(source)) !== source ||
        !(await lstat(source)).isFile() ||
        digest(await readFile(source)) !== expected
      )
        throw invalid(filename, "A registry source changed before apply.")
    const files = await edits()
    const previous = await readRefactorJournal(directory, review)
    if (
      previous &&
      previous.state !== "reverted" &&
      (previous.operation === undefined || previous.operation === "registry.install") &&
      files.every(({ before, after }) => before === after)
    ) {
      const journal = new Map(previous.files.map((entry) => [entry.file, entry]))
      const reviewed = files.map((entry) => {
        const prior = journal.get(entry.file)
        return prior ? { ...entry, before: prior.before } : entry
      })
      if (hash(reviewed) === review) return { file, review, pin, status: "already-current" }
    }
    if (hash(files) !== review)
      throw invalid(filename, "Registry or target files changed. Review the current candidate.")
    if (files.every(({ before, after }) => before === after))
      return { file, review, pin, status: "already-current" }
    await writeRefactor(
      directory,
      {
        review,
        snapshot: materialRevision,
        operation: "registry.install",
        files: files.filter(({ before, after }) => before !== after),
      },
      false,
      {
        scope: "registry",
        resumePending: true,
      },
    )
    return { file, review, pin, status: "applied" }
  })
}
