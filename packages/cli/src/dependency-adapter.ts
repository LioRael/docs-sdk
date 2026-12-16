import type { EntityInput } from "@docs-sdk-dev/core"
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { isAbsolute, join, relative, resolve, sep } from "node:path"
import { findInstalledPackage, type DocumentModule } from "@docs-sdk-dev/reader/node"
import { publishDocumentation } from "./dependency.js"
import { digest } from "@docs-sdk-dev/node/internal/project"

export type DependencySource = {
  name: string
  path: string
  kind: "markdown" | "declaration"
  facts?(
    text: string,
    revision: string,
    software: string,
  ): { facts: { name: string; entity: EntityInput }[]; missing: string[] }
}

/** Adapt explicitly supplied local documentation. The installed software and its configuration are never imported. */
export async function adaptDependencyDocs(options: {
  from: string
  package: string
  version: string
  provider: string
  sources: readonly DependencySource[]
  output: string
}) {
  if (!options.provider.trim() || !options.sources.length)
    throw new Error("Supply an adapter provider and at least one named source.")
  const location = await findInstalledPackage(options.from, options.package)
  if (!location || location.manifest.version !== options.version)
    return {
      status: "gap" as const,
      reason: location ? "version-mismatch" : "package-missing",
      installed: location?.manifest.version,
    }
  const sources = Object.create(null) as NonNullable<DocumentModule["adaptation"]>["sources"]
  const exports = Object.create(null) as DocumentModule["exports"]
  const pages = new Map<string, string>()
  const missing: string[] = []
  const missingFacts: string[] = []
  const facts: EntityInput[] = []
  const names = new Set<string>()
  function reserve(name: string) {
    if (!/^[a-z][a-z0-9-]*$/.test(name) || names.has(name))
      throw new Error("Expected distinct lowercase export names.")
    names.add(name)
  }
  for (const source of options.sources) {
    reserve(source.name)
    if (
      !source.path ||
      isAbsolute(source.path) ||
      source.path.includes("\\") ||
      source.path
        .split("/")
        .some((part) => !part || part === "." || part === ".." || part === "node_modules") ||
      !(source.kind === "markdown"
        ? /\.md$/i.test(source.path)
        : source.kind === "declaration" && /\.d\.[cm]?ts$/.test(source.path))
    )
      throw new Error("Expected a package-relative Markdown or TypeScript declaration file.")
    const path = await realpath(join(location.directory, source.path)).catch((error) => {
      if (error.code !== "ENOENT") throw error
    })
    if (!path) {
      missing.push(source.path)
      continue
    }
    const child = relative(location.directory, path)
    if (
      !child ||
      isAbsolute(child) ||
      child === ".." ||
      child.startsWith(".." + sep) ||
      !(await lstat(path)).isFile()
    )
      throw new Error("Documentation source escapes its package or is not a file.")
    const bytes = await readFile(path)
    const body = bytes.toString("utf8")
    const sha256 = digest(bytes)
    const fence = "~".repeat(
      Math.max(3, ...Array.from(body.matchAll(/^ {0,3}(~+)/gm), (match) => match[1]!.length + 1)),
    )
    const value = source.kind === "markdown" ? body : fence + "typescript\n" + body + "\n" + fence
    sources[source.name] = { path: source.path, kind: source.kind, sha256 }
    if (source.facts) {
      const extracted = source.facts(body, sha256, options.package)
      missingFacts.push(...extracted.missing.map((symbol) => source.path + "#" + symbol))
      for (const { name, entity } of extracted.facts) {
        reserve(name)
        facts.push(entity)
        sources[name] = sources[source.name]!
        exports[name] = { entity: entity.id }
      }
    }
    exports[source.name] = { scope: "dependency", id: source.name }
    pages.set(
      source.name,
      JSON.stringify({
        schemaVersion: 2,
        kind: "document",
        title: source.name,
        blocks: [
          {
            blockId: "origin",
            type: "markdown",
            value:
              "Adapted by " +
              options.provider +
              " from " +
              options.package +
              "@" +
              options.version +
              " (" +
              source.path +
              ").",
          },
          { blockId: "source", type: "markdown", value },
        ],
      }),
    )
  }
  if (missing.length) return { status: "gap" as const, reason: "sources-missing", missing }
  if (missingFacts.length)
    return { status: "gap" as const, reason: "facts-missing", missing: missingFacts }
  const stage = await mkdtemp(join(tmpdir(), "docs-dependency-adapter-"))
  try {
    const directory = join(stage, "content/pages/dependency")
    await mkdir(directory, { recursive: true })
    await writeFile(
      join(stage, "package.json"),
      JSON.stringify({ name: options.package, version: options.version }),
    )
    for (const [name, page] of pages) await writeFile(join(directory, name + ".doc.json"), page)
    const release = await publishDocumentation({
      root: stage,
      output: resolve(options.output),
      exports,
      facts,
      adaptation: { provider: options.provider, sources },
    })
    return { status: "published" as const, ...release, sources }
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}
