import { createHash } from "node:crypto"
import { basename, dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"
import { commands, operations, utilityCommands } from "@docs-sdk-dev/cli"
import { defineCollection, defineTemplate, markdown } from "@docs-sdk-dev/core"
import { extractSdkExports, type SdkExport } from "@docs-sdk-dev/typescript"
import type { EntityInput } from "@docs-sdk-dev/core"

// Resolve the same public entry points a TypeScript consumer imports. A removed
// or renamed public symbol fails the build at capture time.
const modules = [
  ["site/config", "Site configuration", ["defineConfig", "DocsConfig", "defineMeta", "defineComponent", "defineTheme", "defineTokens"]],
  ["core/authoring", "Sources and authoring", ["files", "defineSource", "SourceCollection", "defineCollection", "defineView", "defineTemplate", "extendTemplate", "defineModule"]],
  ["core/context", "Context and bindings", ["defineContext", "defineContextKey", "defineDerivedContext", "contextBinding"]],
  ["core/extensions", "Extensions", ["defineExtension", "Extension", "defineContentType", "defineEntityType", "defineRelationType", "createRegistry"]],
  ["reader", "Portable Reader", ["openDocs", "createReader", "doc", "packageDoc", "semanticOutline", "defineOutline"]],
  ["reader/node", "Installed documentation", ["openPackageDocs", "findInstalledPackage", "createDocumentationResolver"]],
  ["linker", "Dependency resolution", ["resolveIntegration", "compareIntegrationLocks", "resolveModuleImports"]],
  ["solid", "Solid runtime", ["createDocsRuntime", "DocsRuntime", "createDocumentPresenter", "DocsProvider"]],
  ["solid/document", "Solid document parts", ["Document", "useCurrentDocument"]],
  ["react/document", "React server document parts", ["Document", "DocumentDetails"]],
  ["react/document/client", "React bound document parts", ["Document", "useCurrentDocument"]],
  ["react/content", "React content rendering", ["Content", "DocumentContent", "Heading", "Table", "Callout"]],
  ["react/content/client", "React interactive content", ["ContentTabs", "MediaZoom", "PackageInstall", "ApiReference", "Playground"]],
  ["react/outline", "React outline", ["Outline", "ScrollSpy", "useOutline"]],
  ["react/reading", "React reading", ["Reading", "useReadingProgress"]],
  ["react/feedback", "React feedback", ["Feedback", "createFeedbackBehavior"]],
  ["react/navigation", "React navigation", ["Navigation", "Breadcrumb", "Pagination"]],
  ["react/search", "React search", ["Search", "SearchDialog", "useSearchBehavior"]],
  ["react/dimension-picker", "React dimensions", ["Dimension", "DimensionPicker", "useDimensionBehavior"]],
  ["react/theme", "React themes", ["defineTheme", "defineTokens", "DocsLayout", "themeTokenStyles"]],
  ["next/server", "Next.js App Router", ["createDocs", "publicPublication", "openAccessPublication"]],
  ["typescript", "TypeScript references", ["components", "componentLibrary", "sdkReference", "extractSdkExports"]],
  ["openapi", "OpenAPI references", ["apiReference", "extractOpenApi", "openApiEntities"]],
] as const

const source = "reference.ts"
const slug = (entry: string) => entry.replaceAll("/", "-")

function capture() {
  const options: ts.CompilerOptions = { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext }
  const consumer = fileURLToPath(import.meta.url)
  const entries = modules.map(([entry, title, names]) => {
    const specifier = "@docs-sdk-dev/" + entry
    const resolved = ts.resolveModuleName(specifier, consumer, options, ts.sys, undefined, undefined, ts.ModuleKind.ESNext).resolvedModule
    if (!resolved?.isExternalLibraryImport) throw Error("Cannot resolve the installed public entry " + specifier)
    return { entry, title, names, specifier, file: resolved.resolvedFileName }
  })
  const program = ts.createProgram(entries.map(entry => entry.file), options)
  return entries.map(({ entry, title, names, specifier, file }) => {
    const facts = extractSdkExports(program, { source: file, scope: "reference/" + slug(entry), exports: names }, declaration => {
      // Upstream paths identify the owning package in a checkout or npm install.
      const directory = dirname(declaration.fileName)
      const manifest = ts.findConfigFile(directory, ts.sys.fileExists, "package.json")
      if (!manifest) throw Error("Declaration has no package manifest: " + basename(declaration.fileName))
      const pkg = JSON.parse(ts.sys.readFile(manifest)!)
      const path = declaration.fileName.slice(dirname(manifest).length + 1)
      return { source: join(pkg.name, path).replaceAll("\\", "/"), revision: createHash("sha256").update(declaration.text).digest("hex") }
    })
    return { id: slug(entry), title, description: `Public declarations for ${names.slice(0, 3).join(", ")} from ${specifier}.`, source, data: { specifier, facts }, entities: facts }
  })
}

// TypeScript expands anonymous return types for the Reader into tens of
// thousands of characters. Show the exact call parameters and a resolvable
// result type; the semantic entity retains the complete original declaration.
function declarationForReader(symbol: SdkExport, specifier: string) {
  if (symbol.declaration.length < 4000) return symbol.declaration
  const file = ts.createSourceFile("entry.d.ts", symbol.declaration, ts.ScriptTarget.Latest, true)
  const signatures = file.statements.filter(ts.isFunctionDeclaration)
  if (!signatures.length) return symbol.declaration
  const alias = symbol.name[0]!.toUpperCase() + symbol.name.slice(1) + "Result"
  const calls = signatures.map(signature => {
    const returnType = signature.type!
    return symbol.declaration.slice(signature.getStart(file), returnType.getStart(file)) + alias
  })
  return [`type ${alias} = ReturnType<typeof import("${specifier}").${symbol.name}>`, ...calls].join("\n")
}

const apiTemplate = defineTemplate<{ specifier: string; facts: EntityInput<SdkExport>[] }>({
  id: "public-declarations", source,
  sections: [{ id: "exports", title: "Exports", build: ({ data }) => ({
    ...markdown([`Import from \`${data.specifier}\`.`, ...data.facts.flatMap(({ data: symbol }) =>
      [`### ${symbol.name}`, symbol.description, ["```typescript", declarationForReader(symbol, data.specifier), "```"].join("\n")].filter(Boolean))].join("\n\n")),
    derivedFrom: data.facts.map(fact => fact.id),
  }) }],
})

const commandTemplate = defineTemplate<{ markdown: string }>({
  id: "command-table", source,
  sections: [{ id: "commands", build: ({ data }) => markdown(data.markdown) }],
})
const usage = (entry: { name: string; arguments: string }) => "`docs " + [entry.name, entry.arguments].filter(Boolean).join(" ").replaceAll("|", "\\|") + "`"
export function referenceCollections() {
  return [
    defineCollection({ id: "public-api", scope: "reference/api", template: apiTemplate, load: capture }),
    defineCollection({ id: "command-reference", scope: "reference/cli", template: commandTemplate, load() {
      const table = ["| Command | Purpose |", "| --- | --- |",
        ...utilityCommands.map(command => `| ${usage(command)} | ${command.summary.replaceAll("|", "\\|")} |`),
        ...commands.map(command => {
          const operation = operations.find(operation => operation.id === command.operation)!
          return `| ${usage(command)} | ${operation.summary.replaceAll("|", "\\|")} |`
        }),
      ]
      return [{ id: "commands", title: "Command catalog", description: "Look up CLI commands, accepted arguments and their purpose.", data: { markdown: table.join("\n") } }]
    } }),
  ]
}
