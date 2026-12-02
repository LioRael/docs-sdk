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

function returnsJsx(declaration: ts.Declaration) {
  const fn = ts.isVariableDeclaration(declaration) ? declaration.initializer : declaration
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
export function components(options: { entry: string; tsconfig?: string; select?: readonly string[]; id?: (name: string) => string }) {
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
    const path = "/" + options.entry
    const config = "/" + (options.tsconfig ?? "tsconfig.json")
    let configured: ts.CompilerOptions = compilerOptions
    if (options.tsconfig || sources.has(config)) {
      const parsed = ts.readConfigFile(config, name => host.readFile(name))
      const result = ts.parseJsonConfigFileContent(parsed.config ?? {}, {
        ...host, useCaseSensitiveFileNames: true, readDirectory: () => [path],
      }, config.slice(0, config.lastIndexOf("/")) || "/", undefined, config)
      const diagnostic = parsed.error ?? result.errors[0]
      if (diagnostic) throw new DocsError("DOCS_TYPESCRIPT_CONFIG", ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"), { source: config.slice(1) })
      configured = { ...compilerOptions, ...result.options, noLib: true, types: [], noEmit: true }
    }
    const program = ts.createProgram([path], configured, host)
    const checker = program.getTypeChecker()
    const entry = program.getSourceFile(path)
    const module = entry && checker.getSymbolAtLocation(entry)
    if (!module) throw new DocsError("DOCS_TYPESCRIPT_ENTRY", "Expected a captured public TypeScript module.", { source: options.entry })
    const exports = checker.getExportsOfModule(module)
    const selected = new Set(options.select)
    const entries = []
    for (const item of exports.sort((a, b) => a.name < b.name ? -1 : 1)) {
      if (options.select && !selected.has(item.name)) continue
      const alias = !!(item.flags & ts.SymbolFlags.Alias)
      const declaration = (alias ? checker.getAliasedSymbol(item) : item).valueDeclaration
      if (!declaration || item.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)) continue
      if (!options.select && (!/^[A-Z]/.test(item.name) || !returnsJsx(declaration))) continue
      selected.delete(item.name)
      const component = extractProgramComponent(program, { source: path, export: item.name }, file => {
        const input = sources.get(file.fileName)!
        return { source: file.fileName.slice(1), revision: input.revision, git: input.git }
      })
      const id = options.id?.(item.name) ?? item.name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()
      const { ids, entities } = componentEntities(component, { id: "component:" + scope + "/" + id })
      entries.push({ id, title: item.name, source: component.source, data: { component, ids }, entities })
    }
    if (selected.size) throw new DocsError("DOCS_TYPESCRIPT_ENTRY", "Missing selected value exports: " + [...selected].join(", "), { source: options.entry })
    return entries
  }
}
