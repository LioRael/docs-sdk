import { defineSource, readDimensionData, type SourceContext } from "@docs-sdk-dev/core/sources"
import { DocsError, fromJsonSchema, type EntityInput, type Template } from "@docs-sdk-dev/core"
import { defineCollection, defineTemplate } from "@docs-sdk-dev/core/authoring"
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
  introduction?: string
  descriptions?: Readonly<Record<string, string>>
  memberLabels?: Readonly<
    Record<"property" | "parameter" | "result" | "index" | "optional" | "default", string>
  >
}

export interface SdkReferenceModuleText {
  exportsTitle: string
  /** Supports the `{specifier}` placeholder. */
  introduction: string
  /** Supports `{specifier}` and `{exports}`. */
  moduleDescription: string
  titles?: Readonly<Record<string, string>>
  /** Translated display prose keyed by symbol ID or by symbol ID plus member kind and path. */
  descriptions?: Readonly<Record<string, string>>
  memberLabels?: Readonly<
    Record<"property" | "parameter" | "result" | "index" | "optional" | "default", string>
  >
}

export interface SdkModuleReferenceOptions {
  modules: readonly string[] | Readonly<Record<string, SdkReferenceModule>>
  scope?: string
  /** Change only the entity namespace, for example to retain IDs from a previous publication. */
  symbolScope?: string
  template?: Template<SdkReferenceModuleData>
  locale?: string
  messages?: string
  /** List SDK-owned parameters and members separately from emitted signatures. */
  includeMembers?: boolean
}

const textField = { type: "string" } as const
const dictionary = { type: "object", additionalProperties: textField } as const
const moduleText = fromJsonSchema<SdkReferenceModuleText>({
  type: "object",
  additionalProperties: false,
  required: ["exportsTitle", "introduction", "moduleDescription"],
  properties: {
    exportsTitle: textField,
    introduction: textField,
    moduleDescription: textField,
    titles: dictionary,
    descriptions: dictionary,
    memberLabels: {
      type: "object",
      additionalProperties: false,
      required: ["property", "parameter", "result", "index", "optional", "default"],
      properties: {
        property: textField,
        parameter: textField,
        result: textField,
        index: textField,
        optional: textField,
        default: textField,
      },
    },
  },
})

const provider = "@docs-sdk-dev/typescript"
const packageSource = (file: string) =>
  file.slice(file.lastIndexOf("/node_modules/") + "/node_modules/".length)

function codeBlock(declaration: string, language = "typescript") {
  const length = (declaration.match(/`+/g) ?? []).reduce(
    (longest, ticks) => Math.max(longest, ticks.length + 1),
    3,
  )
  const fence = "`".repeat(length)
  return `${fence}${language}\n${declaration}\n${fence}`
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
  revision: "sdk-module-reference-v4",
  source: provider,
  sections: {
    exports: {
      title: "Exports",
      build: ({ data, source }) => ({
        source,
        derivedFrom: data.facts.map((fact) => fact.id),
        markdown: [
          data.introduction ?? `Import from \`${data.specifier}\`.`,
          ...data.facts.flatMap(({ id, data: symbol }) => [
            `### ${symbol.name}`,
            data.descriptions?.[id] ?? symbol.description,
            ...declarationBlocks(symbol),
            symbol.members?.length
              ? codeBlock(
                  symbol.members
                    .map((member) => {
                      const labels = data.memberLabels
                      const label = labels?.[member.kind] ?? member.kind
                      const optional = member.optional ? (labels?.optional ?? "optional") : ""
                      const fallback = member.default
                        ? (labels?.default ?? "Default") + " " + member.default
                        : ""
                      const detail = [
                        member.type,
                        data.descriptions?.[id + "::" + member.kind + ":" + member.path] ??
                          member.description,
                        fallback,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                      return [
                        member.path,
                        "(" + [label, optional].filter(Boolean).join(", ") + ")",
                        detail.replace(/\s*\n\s*/g, " "),
                      ].join("\t")
                    })
                    .join("\n"),
                  "text",
                )
              : undefined,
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
  locale,
  messages,
  includeMembers = false,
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
  const from = defineSource({
    cache: {
      version: "4",
      inputs: "context",
      options: { declarations, symbolScope, locale, messages, includeMembers },
    },
    async load(context: SourceContext) {
      const localizations = messages ? await readDimensionData(context, messages, moduleText) : []
      const captured = await capturedProgram({ modules: specifiers }, context)
      const records = declarations.flatMap(([specifier, configuration]) => {
        const id =
          configuration.id ??
          specifier
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
        const entry = captured.modules.get(specifier)!
        const facts = extractSdkExports(
          captured.program,
          {
            source: entry,
            scope: `${symbolScope}/${id}`,
            exports: configuration.exports,
            includeMembers,
          },
          (file) => ({
            source: packageSource(file.fileName),
            revision: captured.sources.get(file.fileName)!.revision,
          }),
        )
        const names = facts.slice(0, 3).map((fact) => fact.data.name)
        const original = {
          id,
          title: configuration.title ?? specifier,
          description:
            configuration.description ??
            `Public declarations for ${names.join(", ")} from ${specifier}.`,
          source: packageSource(entry),
          data: { specifier, facts },
          entities: facts,
          ...(locale && { dimensions: { locale } }),
        }
        return [
          original,
          ...localizations.map(({ context, data: text, source, revision }) => ({
            ...original,
            dimensions: context,
            provenance: [{ source, revision }],
            title: text.titles?.[specifier] ?? specifier,
            description: text.moduleDescription
              .replaceAll("{specifier}", specifier)
              .replaceAll("{exports}", names.join("、")),
            data: {
              specifier,
              facts,
              introduction: text.introduction.replaceAll("{specifier}", specifier),
              memberLabels: text.memberLabels,
              descriptions: text.descriptions,
            },
            ...(template === groupedTemplate && {
              sections: { exports: { title: text.exportsTitle } },
            }),
          })),
        ]
      })
      return { records }
    },
  })
  return defineExtension({
    id: "presets/sdk-reference/" + scope,
    version: "1",
    collections: [defineCollection({ id: scope, scope, template, from })],
  })
}
