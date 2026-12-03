import { DocsError, type EntityInput, type Template } from "@docs-sdk-dev/core"
import { defineCollection, defineTemplate, type SourceContext } from "@docs-sdk-dev/core/authoring"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import ts from "typescript"
import { capturedProgram } from "./components.js"
import { extractSdkExports, type SdkExport } from "./sdk-exports.js"

export interface SdkReferenceModule {
  /** Preserve a route and its symbol IDs when the package entry changes. */
  id?: string
  title?: string
  description?: string
  /** Public names in display order. Omit to document every export. */
  exports?: readonly string[]
}

export interface SdkReferenceModuleData {
  specifier: string
  facts: readonly EntityInput<SdkExport>[]
}

export interface SdkModuleReferenceOptions {
  modules: readonly string[] | Readonly<Record<string, SdkReferenceModule>>
  scope?: string
  /** Change only the entity namespace, for example to retain IDs from a previous publication. */
  symbolScope?: string
  template?: Template<SdkReferenceModuleData>
}

const provider = "@docs-sdk-dev/typescript"
const packageSource = (file: string) =>
  file.slice(file.lastIndexOf("/node_modules/") + "/node_modules/".length)

function codeBlock(declaration: string) {
  const length = (declaration.match(/`+/g) ?? []).reduce(
    (longest, ticks) => Math.max(longest, ticks.length + 1),
    3,
  )
  const fence = "`".repeat(length)
  return `${fence}typescript\n${declaration}\n${fence}`
}

function declarationBlocks(symbol: SdkExport): string[] {
  const { declaration } = symbol
  if (declaration.length < 4000) return [codeBlock(declaration)]
  const { statements } = ts.createSourceFile(
    "entry.d.ts",
    declaration,
    ts.ScriptTarget.Latest,
    true,
  )
  // Split large overload sets into independently readable signatures without rewriting any return type.
  return statements.length > 1 && statements.every(ts.isFunctionDeclaration)
    ? statements.map((statement) =>
        codeBlock(declaration.slice(statement.getFullStart(), statement.end).trim()),
      )
    : [codeBlock(declaration)]
}

const groupedTemplate = defineTemplate<SdkReferenceModuleData>({
  id: "public-declarations",
  revision: "sdk-module-reference-v1",
  source: provider,
  sections: {
    exports: {
      title: "Exports",
      build: ({ data, source }) => ({
        source,
        derivedFrom: data.facts.map((fact) => fact.id),
        markdown: [
          `Import from \`${data.specifier}\`.`,
          ...data.facts.flatMap(({ data: symbol }) => [
            `### ${symbol.name}`,
            symbol.description,
            ...declarationBlocks(symbol),
          ]),
        ]
          .filter(Boolean)
          .join("\n\n"),
      }),
    },
  },
})

export function moduleReference({
  modules,
  scope = "sdk",
  symbolScope = scope,
  template = groupedTemplate,
}: SdkModuleReferenceOptions) {
  const declarations: [string, SdkReferenceModule][] = Array.isArray(modules)
    ? modules.map((specifier) => [specifier, {}])
    : Object.entries(modules)
  const specifiers = declarations.map(([specifier]) => specifier)
  if (!specifiers.length || new Set(specifiers).size !== specifiers.length)
    throw new DocsError(
      "DOCS_TYPESCRIPT_ENTRY",
      "List one or more distinct public package entries.",
      { source: provider },
    )
  const from = Object.assign(
    async (context: SourceContext) => {
      const captured = await capturedProgram({ modules: specifiers }, context)
      return declarations.map(([specifier, configuration]) => {
        const id =
          configuration.id ??
          specifier
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
        const entry = captured.modules.get(specifier)!
        const facts = extractSdkExports(
          captured.program,
          { source: entry, scope: `${symbolScope}/${id}`, exports: configuration.exports },
          (file) => ({
            source: packageSource(file.fileName),
            revision: captured.sources.get(file.fileName)!.revision,
          }),
        )
        const names = facts.slice(0, 3).map((fact) => fact.data.name)
        return {
          id,
          title: configuration.title ?? specifier,
          description:
            configuration.description ??
            `Public declarations for ${names.join(", ")} from ${specifier}.`,
          source: packageSource(entry),
          data: { specifier, facts },
          entities: facts,
        }
      })
    },
    { cache: { version: "1", inputs: "context" as const, options: { declarations, symbolScope } } },
  )
  return defineExtension({
    id: "presets/sdk-reference/" + scope,
    version: "1",
    collections: [defineCollection({ id: scope, scope, template, from })],
  })
}
