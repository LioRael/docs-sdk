import ts from "typescript"
import { DocsError } from "@docs-sdk-dev/core"

export interface PackageEntry {
  specifier: string
  source: string
}

/** A package may use the same wildcard more than once in a target. All occurrences substitute the same subpath. */
function expandTargets(target: unknown, files: readonly string[], result: Set<string>): boolean {
  if (typeof target === "string" && target.includes("*")) {
    const [prefix, ...suffixes] = target.split("*")
    const fixedLength = target.length - suffixes.length
    for (const file of files) {
      if (!file.startsWith(prefix!)) continue
      const length = (file.length - fixedLength) / suffixes.length
      if (!Number.isInteger(length) || length < 1) continue
      const match = file.slice(prefix!.length, prefix!.length + length)
      if (target.split("*").join(match) === file) result.add(match)
    }
    return true
  }
  if (target && typeof target === "object") {
    const complete = Object.values(target).map((child) => expandTargets(child, files, result))
    return complete.every(Boolean)
  }
  // A fixed target can serve infinitely many public names under a wildcard key.
  return target === null
}

/** Resolve the same public module names a TypeScript consumer can import under its compiler options. */
export function resolvePackageEntries(
  manifest: { name: string; exports?: unknown },
  consumerFile: string,
  options: ts.CompilerOptions,
  host: ts.ModuleResolutionHost,
  mode?: ts.ResolutionMode,
  /** Published files relative to the package root, using './' as in the exports map. */
  packageFiles?: readonly string[],
) {
  const map = manifest.exports
  const keys = map && typeof map === "object" && !Array.isArray(map) ? Object.keys(map) : []
  const entries: PackageEntry[] = []
  const diagnostics: { specifier: string; reason: "pattern" | "unresolved" }[] = []
  if (map === null) return { entries, diagnostics }
  const subpaths = keys.some((key) => key.startsWith("."))
    ? keys.filter((key) => (map as Record<string, unknown>)[key] !== null)
    : ["."]
  const candidates = new Map<string, boolean>()
  for (const key of subpaths.sort()) {
    const specifier = key === "." ? manifest.name : manifest.name + key.slice(1)
    if (!key.includes("*")) {
      candidates.set(specifier, true)
      continue
    }
    if (!packageFiles) {
      diagnostics.push({ specifier, reason: "pattern" })
      continue
    }
    const matches = new Set<string>()
    if (!expandTargets((map as Record<string, unknown>)[key], packageFiles, matches))
      diagnostics.push({ specifier, reason: "pattern" })
    for (const match of matches) {
      const candidate = specifier.replace("*", () => match)
      if (!candidates.has(candidate)) candidates.set(candidate, false)
    }
  }
  for (const specifier of [...candidates.keys()].sort()) {
    const resolved = ts.resolveModuleName(
      specifier,
      consumerFile,
      options,
      host,
      undefined,
      undefined,
      mode,
    ).resolvedModule
    if (resolved) entries.push({ specifier, source: resolved.resolvedFileName })
    else if (candidates.get(specifier)) diagnostics.push({ specifier, reason: "unresolved" })
  }
  return { entries, diagnostics }
}

export interface DocumentedExport {
  specifier: string
  name: string
}

/** Compare public names, including aliases and type-only exports, independently for each entry. */
export function packageExportCoverage(
  program: ts.Program,
  entries: readonly PackageEntry[],
  documented: readonly DocumentedExport[],
) {
  const checker = program.getTypeChecker()
  const key = (item: DocumentedExport) => JSON.stringify([item.specifier, item.name])
  const known = new Set(documented.map(key))
  const exported: DocumentedExport[] = []
  for (const entry of entries) {
    const file = program.getSourceFile(entry.source)
    const symbol = file && checker.getSymbolAtLocation(file)
    if (!symbol)
      throw new DocsError(
        "DOCS_TYPESCRIPT_ENTRY",
        `Expected a module in the host Program for ${entry.specifier}.`,
        { source: entry.source },
      )
    for (const name of checker
      .getExportsOfModule(symbol)
      .map((item) => item.name)
      .sort()) {
      exported.push({ specifier: entry.specifier, name })
    }
  }
  const publicKeys = new Set(exported.map(key))
  const checked = new Set(entries.map((entry) => entry.specifier))
  return {
    exported,
    missing: exported.filter((item) => !known.has(key(item))),
    stale: documented.filter((item) => checked.has(item.specifier) && !publicKeys.has(key(item))),
    unchecked: documented.filter((item) => !checked.has(item.specifier)),
  }
}
