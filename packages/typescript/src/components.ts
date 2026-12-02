import { reactRender } from "./react-render.js"
import ts from "typescript"
import { DocsError, inlineCode, type ReadSource, type Template } from "@docs-sdk-dev/core"
import type { SourceContext } from "@docs-sdk-dev/core/authoring"
import { componentEntities, extractProgramComponent, type ExtractedComponent } from "./index.js"

type ComponentData = { component: ExtractedComponent; ids: ReturnType<typeof componentEntities>["ids"] }

export function componentTemplate(): Template<ComponentData> {
  return { id: "component", source: "@docs-sdk-dev/typescript", revision: "component-template-v1",
    contract: { entityType: "component" }, sections: [
      { id: "source", title: "Source", build: ({ data: { component, ids } }) => ({
        markdown: inlineCode(component.name) + " is exported from " + inlineCode(component.source) + ".",
        source: component.source, derivedFrom: [ids.component],
      }) },
      { id: "props", title: "Props", build: ({ data: { component, ids } }) => component.props.map(prop => ({
        markdown: [inlineCode(prop.name), inlineCode(prop.type), prop.required ? "(required)" : "(optional)", prop.description,
          prop.default === undefined ? "" : "Default: " + inlineCode(prop.default)].filter(Boolean).join(" "),
        source: prop.declaration?.source ?? component.source, derivedFrom: [ids.props[prop.name]!],
      })) },
    ] }
}

function returnsJsx(declaration: ts.Declaration, checker: ts.TypeChecker) {
  const fn = reactRender(declaration, checker)?.render ?? (ts.isVariableDeclaration(declaration) ? declaration.initializer : declaration)
  if (!fn || !(ts.isFunctionDeclaration(fn) || ts.isFunctionExpression(fn) || ts.isArrowFunction(fn)) || !fn.body) return false
  function contains(node: ts.Node): boolean {
    if (ts.isFunctionLike(node)) return false
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) return true
    return ts.forEachChild(node, child => contains(child) || undefined) ?? false
  }
  function returned(node: ts.Node): boolean {
    if (ts.isFunctionLike(node)) return false
    if (ts.isReturnStatement(node)) return !!node.expression && contains(node.expression)
    return ts.forEachChild(node, child => returned(child) || undefined) ?? false
  }
  return ts.isBlock(fn.body) ? returned(fn.body) : contains(fn.body)
}

/** Analyze project TypeScript captured by the host, including local barrel re-exports. */
export interface PublicComponent {
  name: string
  entry: string
  source: string
}
export function components(options: { entry: string | readonly string[]; tsconfig?: string; select?: readonly string[];
  id?: (name: string) => string; filter?: (candidate: PublicComponent) => boolean;
  classify?: (candidate: PublicComponent, inferred: boolean) => boolean;
  map?: (component: ExtractedComponent) => { id?: string; title?: string; description?: string }
}) {
  return async ({ scope, read, files }: SourceContext) => {
    const sources = new Map<string, Awaited<ReturnType<ReadSource>>>()
    await Promise.all(files.filter(path => /\.(?:[cm]?tsx?|json)$/.test(path)).map(async path => sources.set("/" + path, await read(path))))
    const compilerOptions: ts.CompilerOptions = { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.Preserve, noLib: true, types: [], strict: true }
    const host: ts.CompilerHost = {
      fileExists: path => sources.has(path), readFile: path => sources.get(path)?.text,
      getSourceFile(path, target) {
        const file = sources.get(path)
        return file && ts.createSourceFile(path, file.text, target, true)
      },
      getCurrentDirectory: () => "/", getCanonicalFileName: name => name, useCaseSensitiveFileNames: () => true,
      getDefaultLibFileName: () => "lib.d.ts", getNewLine: () => "\n", writeFile() {},
    }
    const paths = [...new Set(typeof options.entry === "string" ? [options.entry] : options.entry)].sort().map(name => "/" + name)
    if (!paths.length) throw new DocsError("DOCS_TYPESCRIPT_ENTRY", "Supply at least one public TypeScript entry.")
    const config = "/" + (options.tsconfig ?? "tsconfig.json")
    let configured: ts.CompilerOptions = compilerOptions
    if (options.tsconfig || sources.has(config)) {
      const parsed = ts.readConfigFile(config, name => host.readFile(name))
      const result = ts.parseJsonConfigFileContent(parsed.config ?? {}, {
        ...host, useCaseSensitiveFileNames: true, readDirectory: () => paths,
      }, config.slice(0, config.lastIndexOf("/")) || "/", undefined, config)
      const diagnostic = parsed.error ?? result.errors[0]
      if (diagnostic) throw new DocsError("DOCS_TYPESCRIPT_CONFIG", ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"), { source: config.slice(1) })
      configured = { ...compilerOptions, ...result.options, noLib: true, types: [], noEmit: true }
    }
    const program = ts.createProgram(paths, configured, host)
    const checker = program.getTypeChecker()
    const selected = new Set(options.select)
    const missing = new Set(selected)
    const entries = []
    const seen = new Map<string, ts.Declaration>()
    for (const path of paths) {
      const entry = program.getSourceFile(path)
      const module = entry && checker.getSymbolAtLocation(entry)
      if (!module) throw new DocsError("DOCS_TYPESCRIPT_ENTRY", "Expected a captured public TypeScript module.", { source: path.slice(1) })
      const exports = checker.getExportsOfModule(module)
      for (const item of exports.sort((a, b) => a.name < b.name ? -1 : 1)) {
        if (options.select && !selected.has(item.name)) continue
        const alias = !!(item.flags & ts.SymbolFlags.Alias)
        const declaration = (alias ? checker.getAliasedSymbol(item) : item).valueDeclaration
        if (!declaration || item.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)) continue
        const candidate = { name: item.name, entry: path.slice(1), source: declaration.getSourceFile().fileName.slice(1) }
        missing.delete(item.name)
        if (options.filter && !options.filter(candidate)) continue
        const inferred = /^[A-Z]/.test(item.name) && returnsJsx(declaration, checker)
        if (!(options.classify?.(candidate, inferred) ?? (options.select ? true : inferred))) continue
        if (seen.get(item.name) === declaration) continue
        seen.set(item.name, declaration)
        const component = extractProgramComponent(program, { source: path, export: item.name }, file => {
          const input = sources.get(file.fileName)!
          return { source: file.fileName.slice(1), revision: input.revision, git: input.git }
        })
        const metadata = options.map?.(component)
        const id = metadata?.id ?? options.id?.(item.name) ?? item.name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()
        const { ids, entities } = componentEntities(component, { id: "component:" + scope + "/" + id })
        entries.push({ id, title: metadata?.title ?? item.name, description: metadata?.description, source: component.source, data: { component, ids }, entities })
      }
    }
    if (missing.size) throw new DocsError("DOCS_TYPESCRIPT_ENTRY", "Missing selected value exports: " + [...missing].join(", "), { source: paths.join(", ") })
    return entries
  }
}
