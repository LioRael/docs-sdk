import ts from "typescript"
import { DocsError } from "@docs-sdk-dev/core"

export interface PackageEntry { specifier: string; source: string }

/** Resolve the same public module names a TypeScript consumer can import under its compiler options. */
export function resolvePackageEntries(
  manifest: { name: string; exports?: unknown },
  consumerFile: string,
  options: ts.CompilerOptions,
  host: ts.ModuleResolutionHost,
  mode?: ts.ResolutionMode,
) {
  const map = manifest.exports
  const keys = map && typeof map === "object" && !Array.isArray(map) ? Object.keys(map) : []
  const entries: PackageEntry[] = []
  const diagnostics: { specifier: string; reason: "pattern" | "unresolved" }[] = []
  if (map === null) return { entries, diagnostics }
  const subpaths = keys.some(key => key.startsWith(".")) ? keys.filter(key => (map as Record<string, unknown>)[key] !== null) : ["."]
  for (const key of subpaths.sort()) {
    const specifier = key === "." ? manifest.name : manifest.name + key.slice(1)
    if (key.includes("*")) {
      diagnostics.push({ specifier, reason: "pattern" })
      continue
    }
    const resolved = ts.resolveModuleName(specifier, consumerFile, options, host, undefined, undefined, mode).resolvedModule
    if (resolved) entries.push({ specifier, source: resolved.resolvedFileName })
    else diagnostics.push({ specifier, reason: "unresolved" })
  }
  return { entries, diagnostics }
}

export interface DocumentedExport { specifier: string; name: string }

/** Compare public names, including aliases and type-only exports, independently for each entry. */
export function packageExportCoverage(program: ts.Program, entries: readonly PackageEntry[], documented: readonly DocumentedExport[]) {
  const checker = program.getTypeChecker()
  const key = (item: DocumentedExport) => JSON.stringify([item.specifier, item.name])
  const known = new Set(documented.map(key))
  const exported: DocumentedExport[] = []
  for (const entry of entries) {
    const file = program.getSourceFile(entry.source)
    const symbol = file && checker.getSymbolAtLocation(file)
    if (!symbol) throw new DocsError("DOCS_TYPESCRIPT_ENTRY", `Expected a module in the host Program for ${entry.specifier}.`, { source: entry.source })
    for (const name of checker.getExportsOfModule(symbol).map(item => item.name).sort()) {
      exported.push({ specifier: entry.specifier, name })
    }
  }
  const publicKeys = new Set(exported.map(key))
  const checked = new Set(entries.map(entry => entry.specifier))
  return { exported, missing: exported.filter(item => !known.has(key(item))),
    stale: documented.filter(item => checked.has(item.specifier) && !publicKeys.has(key(item))),
    unchecked: documented.filter(item => !checked.has(item.specifier)) }
}
