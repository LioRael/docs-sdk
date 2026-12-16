import { defineSource } from "@docs-sdk-dev/core/sources"
import {
  assignedComponents,
  publicComponentNames,
  publicComponentSymbol,
  valueSymbol,
} from "./component-symbols.js"
import { componentContract } from "./component-contract.js"
import { reactRender } from "./react-render.js"
import ts from "typescript"
import { resolvePackageEntries } from "./package-exports.js"
import {
  DocsError,
  inlineCode,
  type ModuleSource,
  type PackageSource,
  type FileSource,
  type ReadSource,
  type Template,
} from "@docs-sdk-dev/core"
import type { SourceContext } from "@docs-sdk-dev/core/sources"
import { componentEntities, extractProgramComponent, type ExtractedComponent } from "./index.js"

export type ComponentData = {
  entry?: string
  specifier?: string
  component: ExtractedComponent
  ids: ReturnType<typeof componentEntities>["ids"]
}

export function componentTemplate(): Template<ComponentData> {
  return {
    id: "component",
    source: "@docs-sdk-dev/typescript",
    revision: "component-template-v1",
    contract: { entityType: "component" },
    sections: [
      {
        id: "source",
        title: "Source",
        build: ({ data: { component, ids } }) => ({
          markdown:
            inlineCode(component.name) + " is exported from " + inlineCode(component.source) + ".",
          source: component.source,
          derivedFrom: [ids.component],
        }),
      },
      {
        id: "props",
        title: "Props",
        build: ({ data: { component, ids } }) =>
          component.props.map((prop) => ({
            markdown: [
              inlineCode(prop.name),
              inlineCode(prop.type),
              prop.required ? "(required)" : "(optional)",
              prop.description,
              prop.default === undefined ? "" : "Default: " + inlineCode(prop.default),
            ]
              .filter(Boolean)
              .join(" "),
            source: prop.declaration?.source ?? component.source,
            derivedFrom: [ids.props[prop.name]!],
          })),
      },
    ],
  }
}

function returnsJsx(declaration: ts.Declaration, checker: ts.TypeChecker) {
  const assigned = assignedComponents(declaration, checker)?.arguments[0]
  const symbol =
    assigned && ts.isIdentifier(assigned) ? checker.getSymbolAtLocation(assigned) : undefined
  const root = symbol && valueSymbol(symbol, checker).valueDeclaration
  if (
    root &&
    root !== declaration &&
    (ts.isFunctionDeclaration(root) ||
      (ts.isVariableDeclaration(root) &&
        root.initializer &&
        (ts.isArrowFunction(root.initializer) || ts.isFunctionExpression(root.initializer))))
  )
    declaration = root
  const fn =
    assigned && (ts.isArrowFunction(assigned) || ts.isFunctionExpression(assigned))
      ? assigned
      : (reactRender(declaration, checker)?.render ??
        (ts.isVariableDeclaration(declaration) ? declaration.initializer : declaration))
  if (
    !fn ||
    !(ts.isFunctionDeclaration(fn) || ts.isFunctionExpression(fn) || ts.isArrowFunction(fn)) ||
    !fn.body
  )
    return false
  function contains(node: ts.Node): boolean {
    if (ts.isFunctionLike(node)) return false
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node))
      return true
    return ts.forEachChild(node, (child) => contains(child) || undefined) ?? false
  }
  function returned(node: ts.Node): boolean {
    if (ts.isFunctionLike(node)) return false
    if (ts.isReturnStatement(node)) return !!node.expression && contains(node.expression)
    return ts.forEachChild(node, (child) => returned(child) || undefined) ?? false
  }
  return ts.isBlock(fn.body) ? returned(fn.body) : contains(fn.body)
}

/** Analyze project TypeScript captured by the host, including local barrel re-exports. */
export interface PublicComponent {
  name: string
  entry: string
  source: string
}
export interface ComponentOptions {
  entry?: string | readonly string[] | ModuleSource | PackageSource | FileSource
  packageJson?: string
  exclude?: readonly string[]
  tsconfig?: string
  select?: readonly string[]
  allowMissing?: boolean
  /** Limit a component's reference to these declared properties, including components that accept arbitrary attributes. */
  props?: "local" | Readonly<Record<string, readonly string[]>>
  onUncertain?: (candidate: PublicComponent) => void
  id?: (name: string) => string
  filter?: (candidate: PublicComponent) => boolean
  classify?: (candidate: PublicComponent, inferred: boolean) => boolean
  map?: (component: ExtractedComponent) => { id?: string; title?: string; description?: string }
}

export async function capturedProgram(
  options: Pick<ComponentOptions, "entry" | "exclude" | "packageJson" | "tsconfig"> & {
    modules?: readonly string[]
  },
  { read, files, readDeclaration, glob }: SourceContext,
  emitDeclarations = false,
) {
  const sources = new Map<string, Awaited<ReturnType<ReadSource>>>()
  const entries =
    typeof options.entry === "string"
      ? [options.entry]
      : Array.isArray(options.entry)
        ? options.entry
        : options.entry && "path" in options.entry
          ? [options.entry.path]
          : []
  const isJavaScript = (path: string) => /\.[cm]?jsx?$/.test(path)
  const javascript = entries.some(
    (pattern) =>
      isJavaScript(pattern) || (/[*?{\[]/.test(pattern) && glob(pattern).some(isJavaScript)),
  )
  async function readInputs(paths: readonly string[]) {
    await Promise.all(paths.map(async (path) => sources.set("/" + path, await read(path))))
  }
  if (!options.modules) await readInputs(files.filter((path) => /\.(?:[cm]?tsx?|json)$/.test(path)))
  const compilerOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowJs: javascript,
    jsx: ts.JsxEmit.Preserve,
    noLib: !readDeclaration,
    types: [],
    strict: true,
  }
  const missingFiles = new Set<string>()
  function sourceFile(path: string) {
    const captured = sources.get(path)
    if (captured || !readDeclaration || missingFiles.has(path)) return captured
    const input = readDeclaration(path)
    if (input) sources.set(path, input)
    else missingFiles.add(path)
    return input
  }
  const host: ts.CompilerHost = {
    fileExists: (path) => !!sourceFile(path),
    readFile: (path) => sourceFile(path)?.text,
    getSourceFile(path, target) {
      const file = sourceFile(path)
      return file && ts.createSourceFile(path, file.text, target, true)
    },
    getCurrentDirectory: () => "/",
    getCanonicalFileName: (name) => name,
    useCaseSensitiveFileNames: () => true,
    getDefaultLibFileName: (opts) =>
      "/node_modules/typescript/lib/" + ts.getDefaultLibFileName(opts),
    getNewLine: () => "\n",
    writeFile() {},
  }
  const reference =
    options.entry && typeof options.entry === "object" && "kind" in options.entry
      ? options.entry
      : undefined
  const patterns: readonly string[] = reference
    ? reference.kind === "package"
      ? []
      : [reference.path]
    : typeof options.entry === "string"
      ? [options.entry]
      : Array.isArray(options.entry)
        ? options.entry
        : []
  const paths = [
    ...new Set(
      patterns.flatMap((pattern) =>
        /[*?{\[]/.test(pattern)
          ? glob(pattern, { exclude: options.exclude }).map((path) => "/" + path)
          : ["/" + pattern],
      ),
    ),
  ].sort()
  const config = "/" + (options.tsconfig ?? "tsconfig.json")
  let configured: ts.CompilerOptions = compilerOptions
  const modules = new Map<string, string>()
  const specifiers = new Map<string, string>()
  if (options.modules) {
    configured = {
      ...compilerOptions,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
    }
    for (const specifier of options.modules) {
      const entry = ts.resolveModuleName(
        specifier,
        "/__docs_consumer__.mts",
        configured,
        host,
        undefined,
        undefined,
        ts.ModuleKind.ESNext,
      ).resolvedModule
      if (!entry?.isExternalLibraryImport || !/\.d\.[cm]?ts$/.test(entry.resolvedFileName))
        throw new DocsError(
          "DOCS_TYPESCRIPT_ENTRY",
          "Install the package and check that this public entry exports TypeScript declarations.",
          { source: specifier },
        )
      modules.set(specifier, entry.resolvedFileName)
    }
    paths.push(...new Set(modules.values()))
  }
  if (options.tsconfig || sources.has(config)) {
    const parsed = ts.readConfigFile(config, (name) => host.readFile(name))
    const result = ts.parseJsonConfigFileContent(
      parsed.config ?? {},
      {
        ...host,
        useCaseSensitiveFileNames: true,
        readDirectory: () =>
          paths.length ? paths : [...sources.keys()].filter((name) => /\.[cm]?tsx?$/.test(name)),
      },
      config.slice(0, config.lastIndexOf("/")) || "/",
      undefined,
      config,
    )
    const diagnostic = parsed.error ?? result.errors[0]
    if (diagnostic)
      throw new DocsError(
        "DOCS_TYPESCRIPT_CONFIG",
        ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
        { source: config.slice(1) },
      )
    configured = { ...compilerOptions, ...result.options, types: [], noEmit: true }
  }
  if (configured.allowJs) await readInputs(files.filter(isJavaScript))
  if (reference?.kind === "package") {
    const manifestPath = "/node_modules/" + reference.package + "/package.json"
    const metadata = sourceFile(manifestPath)
    if (!metadata)
      throw new DocsError("DOCS_TYPESCRIPT_ENTRY", "Missing installed package manifest.", {
        source: manifestPath,
      })
    const manifest = JSON.parse(metadata.text) as { name?: unknown; version?: unknown } | null
    if (manifest?.name !== reference.package || manifest.version !== reference.version)
      throw new DocsError(
        "DOCS_SOURCE_REFERENCE",
        "Installed package does not match the requested name and version.",
        { source: manifestPath },
      )
    const entry = ts.resolveModuleName(
      reference.package,
      "/__docs_consumer__.mts",
      configured,
      host,
      undefined,
      undefined,
      ts.ModuleKind.ESNext,
    ).resolvedModule
    if (!entry || !/\.d\.[cm]?ts$/.test(entry.resolvedFileName))
      throw new DocsError("DOCS_TYPESCRIPT_ENTRY", "Missing public package declarations.", {
        source: reference.package,
      })
    paths.push(entry.resolvedFileName)
  }
  if (options.packageJson) {
    const file = sources.get("/" + options.packageJson)
    if (!file)
      throw new DocsError("DOCS_TYPESCRIPT_ENTRY", "Missing package manifest.", {
        source: options.packageJson,
      })
    const manifest = JSON.parse(file.text) as { name: string; exports?: unknown }
    const base = "/" + options.packageJson.slice(0, options.packageJson.lastIndexOf("/") + 1)
    const publicFiles = [...sources.keys()]
      .filter((name) => name.startsWith(base))
      .map((name) => "./" + name.slice(base.length))
    const { entries, diagnostics } = resolvePackageEntries(
      manifest,
      base + "__consumer__.tsx",
      configured,
      host,
      undefined,
      publicFiles,
    )
    if (diagnostics.length)
      throw new DocsError(
        "DOCS_TYPESCRIPT_ENTRY",
        "Unresolved public entries: " + diagnostics.map((item) => item.specifier).join(", "),
        { source: options.packageJson },
      )
    for (const entry of entries) {
      paths.push(entry.source)
      if (!specifiers.has(entry.source)) specifiers.set(entry.source, entry.specifier)
    }
  }
  if (!paths.length)
    throw new DocsError(
      "DOCS_TYPESCRIPT_ENTRY",
      "Supply a captured JavaScript or TypeScript entry, a matching glob or a package exports manifest.",
    )
  const program = ts.createProgram(
    paths,
    emitDeclarations
      ? { ...configured, declaration: true, noEmit: false, emitDeclarationOnly: true }
      : configured,
    host,
  )
  return { program, paths, reference, sources, modules, specifiers }
}

export function components(options: ComponentOptions) {
  return defineSource<ComponentData>({
    sourceId: "components",
    cache: { version: "3", inputs: "context" as const, options },
    load: async (context: SourceContext) => {
      const { scope } = context
      const { program, paths, reference, sources, specifiers } = await capturedProgram(
        options,
        context,
      )
      const checker = program.getTypeChecker()
      const selection = reference && "export" in reference ? [reference.export] : options.select
      const selected = new Set(selection)
      const missing = new Set(selected)
      const entries = []
      const seen = new Map<string, ts.Declaration>()
      for (const path of [...new Set(paths)].sort()) {
        const entry = program.getSourceFile(path)
        const module = entry && checker.getSymbolAtLocation(entry)
        if (!module)
          throw new DocsError(
            "DOCS_TYPESCRIPT_ENTRY",
            "Expected a captured public TypeScript module.",
            { source: path.slice(1) },
          )
        for (const name of publicComponentNames(module, checker)) {
          if (selection && !selected.has(name)) continue
          const symbol = publicComponentSymbol(module, name, checker)
          if (!symbol?.valueDeclaration) continue
          const declaration = symbol.valueDeclaration
          const candidate = {
            name: name,
            entry: path.slice(1),
            source: declaration.getSourceFile().fileName.slice(1),
          }
          missing.delete(name)
          if (options.filter && !options.filter(candidate)) continue
          const publicName =
            name === "default" &&
            (ts.isFunctionDeclaration(declaration) || ts.isVariableDeclaration(declaration)) &&
            declaration.name &&
            ts.isIdentifier(declaration.name)
              ? declaration.name.text
              : name
          const contract = componentContract(declaration, checker)
          const inferred =
            /^[A-Z]/.test(publicName) && (!!contract || returnsJsx(declaration, checker))
          if (
            !inferred &&
            options.onUncertain &&
            /^[A-Z]/.test(name) &&
            !selection &&
            !options.classify &&
            checker.getTypeAtLocation(declaration).getCallSignatures().length
          )
            options.onUncertain(candidate)
          if (!(options.classify?.(candidate, inferred) ?? (selection ? true : inferred))) continue
          if (seen.get(name) === declaration) continue
          seen.set(name, declaration)
          const component = extractProgramComponent(
            program,
            {
              source: path,
              export: name,
              props: options.props === "local" ? "local" : options.props?.[name],
            },
            (file) => {
              const input = sources.get(file.fileName)!
              return { source: file.fileName.slice(1), revision: input.revision, git: input.git }
            },
          )
          const metadata = options.map?.(component)
          const id =
            metadata?.id ??
            options.id?.(name) ??
            publicName.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()
          const { ids, entities } = componentEntities(component, {
            id: "component:" + scope + "/" + id,
          })
          entries.push({
            id,
            title: metadata?.title ?? publicName,
            description:
              metadata?.description ??
              (ts.displayPartsToString(symbol.getDocumentationComment(checker)) || undefined),
            source: component.source,
            data: {
              component,
              ids,
              entry: candidate.entry,
              ...(specifiers.has(path) && { specifier: specifiers.get(path)! }),
            },
            entities,
          })
        }
      }
      if (!options.allowMissing && missing.size)
        throw new DocsError(
          "DOCS_TYPESCRIPT_ENTRY",
          "Missing selected value exports: " + [...missing].join(", "),
          { source: paths.join(", ") },
        )
      return { records: entries }
    },
  })
}
