import { defineSource, readDimensionData, type SourceContext } from "@docs-sdk-dev/core/sources"
import {
  canonicalJson,
  DocsError,
  editionRoute,
  fromJsonSchema,
  type EntityInput,
  type Template,
} from "@docs-sdk-dev/core"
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
  /** Split one large module into topics while retaining the module route and symbol IDs. */
  topics?: readonly {
    id: string
    title: Readonly<Record<string, string>>
    exports: readonly string[]
  }[]
}

export interface SdkReferenceModuleData {
  specifier: string
  facts: readonly EntityInput<SdkExport>[]
  introduction?: string
  topics?: readonly { href: string; title: string; names: readonly string[] }[]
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

type ExplicitModules = readonly string[] | Readonly<Record<string, SdkReferenceModule>>

/** Discover typed public entries of these installed packages. */
export interface SdkPackageReferenceOptions extends Omit<SdkModuleReferenceOptions, "modules"> {
  packages: readonly string[]
  /** Override metadata or omit an entry that has its own guide. */
  modules?: Readonly<Record<string, SdkReferenceModule | false>>
}

export interface SdkModuleReferenceOptions {
  modules: ExplicitModules
  scope?: string
  /** Change only the entity namespace, for example to retain IDs from a previous publication. */
  symbolScope?: string
  template?: Template<SdkReferenceModuleData>
  locale?: string
  messages?: string
  /** List SDK-owned parameters and members separately from emitted signatures. */
  includeMembers?: boolean
  /** Match the project edition URL style when rendering reference topic links. */
  topicRouteStyle?: Parameters<typeof editionRoute>[2]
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
          ...(data.topics ?? []).flatMap(({ href, title, names }) => [
            `[${title}](${href})`,
            ...names.map(
              (name) => `### ${name}

[${title}](${href}#${name.toLowerCase()})`,
            ),
          ]),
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

function moduleId(specifier: string) {
  return specifier
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}

function packageModules(
  packages: readonly string[],
  overrides: Readonly<Record<string, SdkReferenceModule | false>>,
  read: SourceContext["readDeclaration"],
): [string, SdkReferenceModule][] {
  const found = new Map<string, SdkReferenceModule>()
  for (const name of packages) {
    if (!/^(?:@[a-z0-9_][a-z0-9._-]*\/)?[a-z0-9_][a-z0-9._-]*$/i.test(name))
      throw new DocsError("DOCS_TYPESCRIPT_ENTRY", "Expected an installed package name.", {
        source: name,
      })
    const input = read?.(`/node_modules/${name}/package.json`)
    if (!input)
      throw new DocsError("DOCS_TYPESCRIPT_ENTRY", "Install the package before documenting it.", {
        source: name,
      })
    const manifest = ts.parseConfigFileTextToJson(`${name}/package.json`, input.text)
    const entries = manifest.config as { exports?: unknown } | undefined
    if (manifest.error)
      throw new DocsError("DOCS_TYPESCRIPT_ENTRY", "Unable to read package exports.", {
        source: name,
      })
    const exports = entries?.exports
    const map = exports && typeof exports === "object" ? Object.entries(exports) : []
    const candidates = map.some(([key]) => key.startsWith(".")) ? map : ([[".", exports]] as const)
    for (const [key, target] of candidates) {
      if (key.startsWith("./internal/") || (!key.startsWith("./") && key !== ".")) continue
      const specifier = key === "." ? name : name + key.slice(1)
      const override = Object.hasOwn(overrides, specifier) ? overrides[specifier] : undefined
      if (override === false || (!override && !typedExport(target))) continue
      if (key.includes("*"))
        throw new DocsError(
          "DOCS_TYPESCRIPT_ENTRY",
          "List concrete entries with modules (or exclude this pattern) to document wildcard exports.",
          { source: specifier },
        )
      const unscoped = specifier.replace(/^@[^/]+\//, "")
      found.set(specifier, { id: moduleId(unscoped), ...override })
    }
  }
  for (const [specifier, override] of Object.entries(overrides)) {
    if (override !== false && !found.has(specifier))
      throw new DocsError(
        "DOCS_TYPESCRIPT_ENTRY",
        "Module override does not match a package export.",
        {
          source: specifier,
        },
      )
  }
  const result = [...found.entries()].sort(([a], [b]) => (a < b ? -1 : a === b ? 0 : 1))
  if (
    !result.length ||
    new Set(result.map(([specifier, config]) => config.id ?? moduleId(specifier))).size !==
      result.length
  )
    throw new DocsError(
      "DOCS_TYPESCRIPT_ENTRY",
      "Discover at least one module and give modules with colliding IDs distinct overrides.",
      { source: provider },
    )
  return result
}

function typedExport(target: unknown): boolean {
  if (typeof target === "string") return /\.d\.[cm]?ts$/.test(target)
  return (
    !!target &&
    typeof target === "object" &&
    Object.entries(target).some(([key, value]) => key !== "require" && typedExport(value))
  )
}

async function extract(
  modules: readonly [string, SdkReferenceModule][],
  context: SourceContext,
  symbolScope: string,
  includeMembers: boolean,
) {
  const captured = await capturedProgram(
    { modules: modules.map(([specifier]) => specifier) },
    context,
  )
  return modules.map(([specifier, configuration]) => {
    const id = configuration.id ?? moduleId(specifier)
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
    return { id, specifier, facts, source: packageSource(entry), configuration }
  })
}

function localizedFacts(
  facts: readonly EntityInput<SdkExport>[],
  descriptions: SdkReferenceModuleText["descriptions"],
  context: NonNullable<EntityInput["context"]>,
  provenance: EntityInput["provenance"],
) {
  return facts.map((fact) => {
    const { id, data } = fact
    const description = descriptions?.[id] ?? data.description
    const members = data.members?.map((member) => {
      const description = descriptions?.[id + "::" + member.kind + ":" + member.path]
      return description === undefined || description === member.description
        ? member
        : { ...member, description }
    })
    if (
      description === data.description &&
      members?.every((member, index) => member === data.members?.[index]) !== false
    )
      return fact
    return {
      ...fact,
      context,
      data: { ...data, description, ...(members && { members }) },
      provenance: [...fact.provenance, ...provenance],
    }
  })
}

export function moduleReference(options: SdkModuleReferenceOptions | SdkPackageReferenceOptions) {
  const {
    scope = "sdk",
    symbolScope = scope,
    template = groupedTemplate,
    locale,
    messages,
    includeMembers = false,
    topicRouteStyle,
  } = options
  const packages = "packages" in options ? options.packages : undefined
  const overrides = "packages" in options ? (options.modules ?? {}) : {}
  const declarations: [string, SdkReferenceModule][] =
    "packages" in options
      ? []
      : Array.isArray(options.modules)
        ? options.modules.map((specifier) => [specifier, {}])
        : Object.entries(options.modules)
  const specifiers = declarations.map(([specifier]) => specifier)
  if (
    packages
      ? !packages.length || new Set(packages).size !== packages.length
      : !specifiers.length || new Set(specifiers).size !== specifiers.length
  )
    throw new DocsError(
      "DOCS_TYPESCRIPT_ENTRY",
      "List one or more distinct packages or public entries.",
      { source: provider },
    )
  const from = defineSource({
    cache: {
      version: "7",
      inputs: "context",
      options: {
        declarations,
        packages,
        overrides,
        symbolScope,
        locale,
        messages,
        includeMembers,
        topicRouteStyle,
      },
    },
    async load(context: SourceContext) {
      const extractModules = (readDeclaration: SourceContext["readDeclaration"]) =>
        extract(
          packages ? packageModules(packages, overrides, readDeclaration) : declarations,
          { ...context, readDeclaration },
          symbolScope,
          includeMembers,
        )
      const extracted = context.memoizeDeclarations
        ? await context.memoizeDeclarations(
            JSON.stringify([
              "sdk-module-reference-v2",
              ts.version,
              declarations,
              packages,
              overrides,
              symbolScope,
              includeMembers,
            ]),
            extractModules,
          )
        : await extractModules(context.readDeclaration)
      const originals = packages ? extracted.filter(({ facts }) => facts.length > 0) : extracted
      const defaults: SdkReferenceModuleText = {
        exportsTitle: "Exports",
        introduction: "Import from `{specifier}`.",
        moduleDescription: "Public declarations for {exports} from {specifier}.",
        titles: Object.fromEntries(originals.map(({ specifier }) => [specifier, specifier])),
        descriptions: Object.fromEntries(
          originals.flatMap(({ facts }) =>
            facts.flatMap(({ id, data }) => [
              [id, data.description ?? ""] as const,
              ...(data.members ?? []).map(
                (member) =>
                  [id + "::" + member.kind + ":" + member.path, member.description ?? ""] as const,
              ),
            ]),
          ),
        ),
        memberLabels: {
          property: "property",
          parameter: "parameter",
          result: "result",
          index: "index",
          optional: "optional",
          default: "Default",
        },
      }
      const base: Record<string, string> = locale ? { locale } : {}
      const localizations = messages
        ? (await readDimensionData(context, messages, moduleText, { ...defaults }, [base])).filter(
            ({ context }) => !locale || Object.keys(context).length,
          )
        : []
      const baseTranslated = localizations.some(
        ({ context }) => canonicalJson(context) === canonicalJson(base),
      )
      for (const variant of localizations)
        for (const field of ["titles", "descriptions"] as const)
          for (const name of Object.keys(variant.data[field] ?? {}))
            if (!Object.hasOwn(defaults[field]!, name))
              throw new DocsError(
                "DOCS_DATA_INVALID",
                "No TypeScript reference " + field + " field matches " + name + ".",
                {
                  source: variant.source,
                },
              )
      const moduleRecords = originals.flatMap(({ id, specifier, facts, configuration, source }) => {
        const names = facts.slice(0, 3).map((fact) => fact.data.name)
        const original = {
          id,
          title: configuration.title ?? specifier,
          description:
            configuration.description ??
            `Public declarations for ${names.join(", ")} from ${specifier}.`,
          source,
          data: { specifier, facts },
          meta: { moduleSpecifier: specifier },
          entities: facts,
          ...(locale && { dimensions: { locale } }),
        }
        return [
          ...(baseTranslated ? [] : [original]),
          ...localizations.map(({ context, data: text, provenance, review }) => {
            const descriptionKeys = new Set(
              facts.flatMap(({ id, data }) => [
                id,
                ...(data.members ?? []).map(({ kind, path }) => id + "::" + kind + ":" + path),
              ]),
            )
            // Module titles are package specifiers. Every other text field this page shows needs review.
            const reads = ([field, key]: readonly string[]) =>
              field === "descriptions"
                ? descriptionKeys.has(key!)
                : field === "memberLabels"
                  ? facts.some(({ data }) => data.members?.length)
                  : field !== "titles"
            const descriptions =
              text.descriptions &&
              Object.fromEntries(
                facts.flatMap(({ id, data }) =>
                  [
                    id,
                    ...(data.members ?? []).map(({ kind, path }) => id + "::" + kind + ":" + path),
                  ].flatMap((key) => {
                    const value = text.descriptions?.[key]
                    return value === undefined || value === defaults.descriptions?.[key]
                      ? []
                      : [[key, value]]
                  }),
                ),
              )
            return {
              ...original,
              dimensions: context,
              provenance,
              entities: localizedFacts(facts, descriptions, context, provenance),
              ...(review && {
                derivationOverlay: { source: review.source, pending: review.pending.filter(reads) },
              }),
              title: text.titles?.[specifier] ?? specifier,
              description: text.moduleDescription
                .replaceAll("{specifier}", specifier)
                .replaceAll("{exports}", names.join("、")),
              data: {
                specifier,
                facts,
                introduction: text.introduction.replaceAll("{specifier}", specifier),
                memberLabels: text.memberLabels,
                descriptions,
              },
              ...(template === groupedTemplate && {
                sections: { exports: { title: text.exportsTitle } },
              }),
            }
          }),
        ]
      })
      const records = moduleRecords.flatMap((parent) => {
        const source = originals.find(({ id }) => id === parent.id)!
        const topics = source.configuration.topics
        if (!topics?.length) return [parent]
        const used = new Set<string>()
        const names = new Set(parent.data.facts.map(({ data }) => data.name))
        const local = parent.dimensions?.locale ?? "en"
        const sections = topics.map((topic) => {
          if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic.id) || !topic.exports.length)
            throw new DocsError(
              "DOCS_TYPESCRIPT_ENTRY",
              "Expected a named, nonempty reference topic.",
              {
                source: source.specifier,
              },
            )
          for (const name of topic.exports) {
            if (!names.has(name) || used.has(name))
              throw new DocsError(
                "DOCS_TYPESCRIPT_ENTRY",
                "Unknown or repeated reference topic export: " + name,
                {
                  source: source.specifier,
                },
              )
            used.add(name)
          }
          const id = parent.id + "-" + topic.id
          return {
            id,
            href: editionRoute(
              { scope, id, dimensions: parent.dimensions ?? {} },
              id,
              topicRouteStyle,
            ),
            title: topic.title[local] ?? topic.title.en ?? topic.id,
            names: topic.exports,
          }
        })
        if (used.size !== names.size)
          throw new DocsError(
            "DOCS_TYPESCRIPT_ENTRY",
            "Reference topics must cover every export.",
            {
              source: source.specifier,
            },
          )
        return [
          { ...parent, data: { ...parent.data, facts: [], topics: sections }, entities: [] },
          ...sections.map((topic) => {
            const contains = ({ data }: EntityInput<SdkExport>) => topic.names.includes(data.name)
            return {
              ...parent,
              id: topic.id,
              title: topic.title,
              description: topic.title + " · " + source.specifier,
              meta: { ...parent.meta, moduleSpecifier: source.specifier + " · " + topic.title },
              data: { ...parent.data, facts: parent.data.facts.filter(contains) },
              entities: parent.entities.filter(contains),
            }
          }),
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
