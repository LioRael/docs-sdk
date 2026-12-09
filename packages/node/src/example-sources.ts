import { builtinModules } from "node:module"
import { posix } from "node:path"
import type TypeScript from "typescript"
import type { DefinedExample, ExampleModule } from "@docs-sdk-dev/core"
import { packageInstallCommands } from "@docs-sdk-dev/core/internal/reading"
import { isSoftwarePackageName } from "@docs-sdk-dev/reader"

type Files = ReadonlyMap<string, { text: string; git?: unknown }>

const scriptFile = /\.[cm]?[jt]sx?$/
const builtins = new Set(builtinModules)

function packageName(specifier: string) {
  const name = specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/")
  if (name.startsWith("node:") || builtins.has(name) || !isSoftwarePackageName(name)) return
  return name
}

/**
 * Resolves the sources of examples that opt in by supplying a setup with no package list. Explicit
 * source bundles remain unchanged.
 */
export async function resolveExampleSources(
  examples: readonly DefinedExample[],
  files: Files,
): Promise<DefinedExample[]> {
  const infer = (module: ExampleModule) =>
    !module.resource && !!module.setup && module.setup.packages.length === 0
  const needsInference = (asset: DefinedExample) =>
    (asset.example.variants ?? [asset.example]).some(infer)
  if (!examples.some(needsInference)) return [...examples]
  const ts = await import("typescript")
  const compilerOptions = { moduleResolution: ts.ModuleResolutionKind.Bundler }
  const lookup: TypeScript.ModuleResolutionHost = {
    fileExists: (path) => files.has(path),
    readFile: (path) => files.get(path)?.text,
  }
  const local = (path: string) =>
    !path.split("/").some((part) => part.startsWith(".")) &&
    files.has(path) &&
    !files.get(path)!.git
  function resolveLocal(from: string, specifier: string) {
    const path = posix.normalize(posix.join(posix.dirname(from), specifier))
    if (path === ".." || path.startsWith("../")) return
    if (local(path)) return path
    const resolved = ts.resolveModuleName(
      "./" + posix.relative(posix.dirname(from), path),
      from,
      compilerOptions,
      lookup,
    ).resolvedModule?.resolvedFileName
    return resolved && local(resolved) ? resolved : undefined
  }
  const edges = new Map<string, { files: string[]; packages: string[] }>()
  function imports(file: string) {
    let found = edges.get(file)
    if (found) return found
    found = { files: [], packages: [] }
    edges.set(file, found)
    const text = files.get(file)?.text ?? ""
    const specifiers = scriptFile.test(file)
      ? [
          ...Array.from(
            text.matchAll(/^\s*(?:\/\/|\/?\*+)\s*@jsxImportSource\s+([^\s*]+)/gm),
            ([, name]) => name!,
          ),
          ...ts.preProcessFile(text, true, true).importedFiles.map(({ fileName }) => fileName),
        ]
      : file.endsWith(".css")
        ? Array.from(text.matchAll(/@import\s+(?:url\(\s*)?["']([^"']+)["']/g), ([, name]) => name!)
        : []
    for (const raw of specifiers) {
      const specifier = raw.split(/[?#]/, 1)[0]!
      if (/^\.{1,2}\//.test(specifier)) {
        const target = resolveLocal(file, specifier)
        if (target) found.files.push(target)
      } else {
        const name = packageName(specifier)
        if (name) found.packages.push(name)
      }
    }
    return found
  }
  function resolveModule<T extends ExampleModule>(module: T): T {
    if (!infer(module)) return module
    const shown = new Set([module.source, ...(module.files ?? [])])
    const packages = new Set<string>()
    for (const file of shown) {
      if (!local(file)) continue
      const next = imports(file)
      next.files.forEach((dependency) => shown.add(dependency))
      next.packages.forEach((name) => packages.add(name))
    }
    const { setup: _setup, ...rest } = module
    return {
      ...(rest as T),
      ...(shown.size > 1 || module.files ? { files: [...shown] } : {}),
      ...(packages.size > 0 && {
        setup: {
          environment: module.setup!.environment,
          packages: [...packages],
          installCommands: packageInstallCommands([...packages]),
        },
      }),
    }
  }
  return examples.map((asset) => {
    if (!needsInference(asset)) return asset
    const { example } = asset
    return {
      ...asset,
      example: example.variants
        ? {
            ...example,
            variants: example.variants.map(resolveModule),
          }
        : resolveModule(example),
    }
  })
}
