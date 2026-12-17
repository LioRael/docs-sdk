import { scopedValues } from "./scoped-values.js"
import { analyzeProjectSemantics, prepareProjectAnalysis } from "./project-analysis.js"
import { randomUUID } from "node:crypto"
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { dirname, posix } from "node:path"
import {
  isComputeArguments,
  isDocumentProps,
  isDocumentStateDerivations,
  record,
} from "@docs-sdk-dev/reader/content-schema"
import { initialDocumentState } from "@docs-sdk-dev/core/context"
import { pageAnchors, parsePageFrontmatter, projectJsonSchema } from "@docs-sdk-dev/core"
import { projectResourceFile } from "@docs-sdk-dev/core/resources"
import { dimensionValueIds } from "@docs-sdk-dev/reader"
import { projectReadingChoices } from "@docs-sdk-dev/reader"
import {
  type AccessView,
  type ComponentDefinition,
  type ComponentProp,
  type Document,
  type SemanticIndex,
} from "@docs-sdk-dev/core"
import type { ProjectDefinition, ProjectResourceOrigin } from "./load-config.js"
import {
  planPublicationAccess,
  populateAccessPresentation,
  publicPublicationAccess,
} from "./access-publication.js"
import { capture, type Snapshot } from "./project.js"

export type ProjectSymbolKind =
  ProjectResourceOrigin["kind"] | "document" | "section" | "entity" | "dimension"
type Literal = string | number | boolean | null
export interface ProjectSymbol {
  kind: ProjectSymbolKind
  id: string
  owner?: string
  file?: string
  line?: number
  title?: string
  route?: string
  routes?: readonly string[]
  anchors?: readonly string[]
  authoring?: readonly {
    route: string
    anchors: readonly string[]
    values: string
    template: string | null
    params?: NonNullable<Document["routeParameters"]>
    bindings?: readonly NonNullable<Document["sourceBinding"]>[]
  }[]
  values?: readonly Literal[]
  props?: Readonly<Record<string, ComponentProp>>
  componentSchema?: unknown
  extension?: string
}

function objectSchema(value: unknown) {
  if (value && typeof value === "object" && !Array.isArray(value))
    return value as Record<string, unknown>
}

export function componentProps(
  definition: ComponentDefinition,
): Readonly<Record<string, ComponentProp>> {
  if (definition.props) return definition.props
  const schema = objectSchema(projectJsonSchema(definition.schema, "input"))
  const required = Array.isArray(schema?.required) ? schema.required : []
  return Object.fromEntries(
    Object.entries(objectSchema(schema?.properties) ?? {}).map(([name, value]) => {
      const property = objectSchema(value)
      const type = property?.type
      const values =
        Array.isArray(property?.enum) && property.enum.every((value) => typeof value === "string")
          ? (property.enum as string[])
          : undefined
      return [
        name,
        {
          type:
            values || type === "string"
              ? "string"
              : type === "number" || type === "integer"
                ? "number"
                : type === "boolean"
                  ? "boolean"
                  : "json",
          ...(values && { values }),
          required: required.includes(name),
          ...(typeof property?.description === "string" && { description: property.description }),
        } satisfies ComponentProp,
      ]
    }),
  )
}

interface ProjectSymbolInput {
  snapshot: Snapshot
  definition: ProjectDefinition
  documents: readonly Document[]
  index?: SemanticIndex
}

/** Read authoring symbols from an already resolved project. The publication form uses the host access view. */
export function projectSymbols(
  { snapshot, definition, documents, index }: ProjectSymbolInput,
  {
    publicOnly = false,
    visibility,
    authoring = false,
  }: {
    publicOnly?: boolean
    authoring?: boolean
    visibility?: { view: AccessView; privateSources: ReadonlySet<string> }
  } = {},
): readonly ProjectSymbol[] {
  const dimensions = [
    ...(definition.dimensionDeclarations ?? []),
    ...documents.flatMap((document) => document.dimensionDeclarations ?? []),
  ]
  const access =
    publicOnly && !visibility ? planPublicationAccess(definition, documents, snapshot) : undefined
  if (access) {
    if (definition.derivedDimensionSources) {
      const full = index ?? analyzeProjectSemantics(documents, definition).index
      populateAccessPresentation(access, definition, documents, full, snapshot)
    } else access.dimensionDeclarations = dimensions
  }
  const visible = visibility?.view ?? (access && publicPublicationAccess(access, documents))
  if (visible && !visible.siteAllowed) return []
  const pages = visible ? visible.documents : documents
  const privateSources = visibility?.privateSources ?? new Set(access?.privateSources)
  const resolveValues = authoring ? scopedValues(snapshot, definition).namedValues : undefined
  const symbols = new Map<string, ProjectSymbol>()
  const put = (symbol: ProjectSymbol) => {
    const key = JSON.stringify([symbol.kind, symbol.owner, symbol.id])
    const prior = symbols.get(key)
    if (!prior) symbols.set(key, symbol)
    else {
      const chosen = !prior.file && symbol.file ? symbol : prior
      symbols.set(key, {
        ...chosen,
        ...(symbol.authoring && { authoring: [...(prior.authoring ?? []), ...symbol.authoring] }),
        ...(symbol.routes || prior.routes
          ? { routes: [...new Set([...(prior.routes ?? []), ...(symbol.routes ?? [])])] }
          : {}),
        ...(symbol.anchors || prior.anchors
          ? { anchors: [...new Set([...(prior.anchors ?? []), ...(symbol.anchors ?? [])])] }
          : {}),
        ...(symbol.values || prior.values
          ? { values: [...new Set([...(prior.values ?? []), ...(symbol.values ?? [])])] }
          : {}),
      })
    }
  }
  put({ kind: "outline", id: "compact" })
  put({ kind: "outline", id: "full" })
  const hiddenContexts = new Set<string>()
  for (const { restricted, ...record } of definition.resourceOrigins?.() ?? []) {
    if (publicOnly && (restricted || privateSources.has(record.file))) {
      if (record.kind === "context") hiddenContexts.add(record.id)
      continue
    }
    const component =
      record.kind === "component" && definition.components?.find((item) => item.name === record.id)
    put({
      ...record,
      ...(component && {
        title: component.description,
        props: componentProps(component),
        componentSchema: projectJsonSchema(component.schema, "input"),
      }),
    })
  }
  const literal = (value: unknown): value is Literal =>
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  for (const key of definition.site?.context?.keys ?? [])
    if (!hiddenContexts.has(key.id))
      put({ kind: "context", id: key.id, values: key.values?.filter(literal) })
  for (const document of pages) {
    const id = document.identity.scope + "/" + document.identity.id
    const origin = document.provenance[0]
    const anchors = pageAnchors(document)
    const source = document.origin?.authored ?? origin?.source
    const resolved = source && resolveValues?.(source)
    const templateId =
      typeof document.meta?.template === "string" ? document.meta.template : document.template?.id
    const template = templateId && symbols.get(JSON.stringify(["template", undefined, templateId]))
    const bindings = [
      document,
      ...(document.contextVariants?.map(({ document }) => document) ?? []),
    ].flatMap(({ sourceBinding }) =>
      sourceBinding && symbols.has(JSON.stringify(["source", undefined, sourceBinding.source]))
        ? [sourceBinding]
        : [],
    )
    const publicValues = resolved
      ? Object.fromEntries(
          Object.entries(resolved.named).filter(
            ([name]) => !privateSources.has(resolved.namedOrigins[name]?.source ?? ""),
          ),
        )
      : {}
    put({
      kind: "document",
      id,
      title: document.title,
      route: document.route,
      routes: [document.route],
      anchors,
      ...(authoring && {
        authoring: [
          {
            route: document.route,
            anchors,
            values: valueType(publicValues),
            template: template ? template.id : null,
            ...(document.routeParameters && { params: document.routeParameters }),
            ...(bindings.length && { bindings }),
          },
        ],
      }),
      file: origin?.source,
      line: origin?.range?.start,
    })
    for (const section of document.sections) {
      const sectionOrigin = section.artifacts[0]?.provenance[0] ?? origin
      put({
        kind: "section",
        id: section.id,
        owner: id,
        title: section.title,
        file: sectionOrigin?.source,
        line: sectionOrigin?.range?.start,
      })
    }
    for (const [dimension, value] of Object.entries(document.identity.dimensions))
      put({ kind: "dimension", id: dimension, values: [value] })
  }
  for (const declaration of visible ? (visible.dimensionDeclarations ?? []) : dimensions) {
    if (privateSources.has(declaration.source ?? "")) continue
    for (const [id, axis] of Object.entries(declaration.definitions))
      put({
        kind: "dimension",
        id,
        file: declaration.source,
        values: axis.values && dimensionValueIds(axis.values),
      })
  }
  for (const [id, axis] of Object.entries(
    projectReadingChoices(visible?.dimensionDeclarations ?? definition.dimensionDeclarations),
  ))
    put({ kind: "dimension", id, values: axis.values })
  // A full project needs its inherited dimensions alongside document-local
  // declarations. A filtered view can only index its own entities and relations.
  const facts =
    ((visibility || !visible) && index) ||
    analyzeProjectSemantics(
      pages,
      visible
        ? {
            registry: definition.registry,
            entities: visible.entities,
            relations: visible.relations,
          }
        : definition,
      { derivations: !visible },
    ).index
  for (const item of facts.entities) {
    const origin = item.variants[0]?.provenance[0]
    put({
      kind: "entity",
      id: item.id,
      title: item.type,
      file: origin?.source,
      line: origin?.range?.start,
    })
  }
  return [...symbols.values()].sort(
    (a, b) =>
      a.kind.localeCompare(b.kind) ||
      (a.owner ?? "").localeCompare(b.owner ?? "") ||
      a.id.localeCompare(b.id),
  )
}

const union = (values: Iterable<Literal>) =>
  [...new Set(values)]
    .map((value) => JSON.stringify(value))
    .sort()
    .join(" | ") || "never"

function schemaType(value: unknown, depth = 0, root = value): string {
  const schema = objectSchema(value)
  if (value === false) return "never"
  if (!schema || depth >= 10) return "JsonValue"
  const child = (value: unknown) => schemaType(value, depth + 1, root)
  if (typeof schema.$ref === "string" && schema.$ref.startsWith("#/")) {
    const target = schema.$ref
      .slice(2)
      .split("/")
      .reduce<unknown>(
        (current, token) =>
          objectSchema(current)?.[token.replaceAll("~1", "/").replaceAll("~0", "~")],
        root,
      )
    return child(target)
  }
  if (Array.isArray(schema.allOf) && schema.allOf.length)
    return schema.allOf.map((item) => "(" + child(item) + ")").join(" & ")

  const literal = (value: unknown): value is Literal =>
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  if (Object.hasOwn(schema, "const") && literal(schema.const)) return JSON.stringify(schema.const)
  if (Array.isArray(schema.enum) && schema.enum.every(literal)) return union(schema.enum)
  const alternatives = schema.anyOf ?? schema.oneOf
  if (Array.isArray(alternatives)) return alternatives.map(child).join(" | ") || "never"
  if (Array.isArray(schema.type))
    return schema.type.map((type: unknown) => child({ ...schema, type })).join(" | ") || "never"
  if (schema.type === "array") return `Array<${child(schema.items)}>`
  if (schema.type === "object" || schema.properties) {
    const fields = objectSchema(schema.properties)
    if (!fields) return "{ [key: string]: JsonValue }"
    const required = Array.isArray(schema.required) ? schema.required : []
    return (
      "{ " +
      Object.entries(fields)
        .map(
          ([name, field]) =>
            JSON.stringify(name) + (required.includes(name) ? "" : "?") + ": " + child(field),
        )
        .join("; ") +
      " }"
    )
  }
  return schema.type === "integer" || schema.type === "number"
    ? "number"
    : schema.type === "string" || schema.type === "boolean" || schema.type === "null"
      ? schema.type
      : "JsonValue"
}

function valueType(value: import("@docs-sdk-dev/reader/content-schema").JsonValue): string {
  if (value === null) return "null"
  if (Array.isArray(value))
    return `Array<${[...new Set(value.map(valueType))].join(" | ") || "JsonValue"}>`
  if (typeof value !== "object") return typeof value
  return `{ ${Object.entries(value)
    .map(([key, field]) => JSON.stringify(key) + ": " + valueType(field))
    .join("; ")} }`
}

/** Emit standalone development-time declarations from the same access-filtered compilation as Site. */
export async function generateProjectDeclarations(root: string): Promise<string> {
  const snapshot = await capture(root)
  const { definition, model } = await prepareProjectAnalysis(root, snapshot)
  const documents = await model.compile({ checkLinks: false })
  return projectDeclarations({ snapshot, definition, documents })
}

export function projectDeclarations(input: ProjectSymbolInput, projectFromDeclarations = ".") {
  const symbols = projectSymbols(input, { publicOnly: true, authoring: true })
  const byKind = new Map<ProjectSymbolKind, ProjectSymbol[]>()
  const sections = new Map<string, string[]>()
  for (const symbol of symbols) {
    const group = byKind.get(symbol.kind)
    if (group) group.push(symbol)
    else byKind.set(symbol.kind, [symbol])
    if (symbol.kind === "section" && symbol.owner !== undefined) {
      const owned = sections.get(symbol.owner)
      if (owned) owned.push(symbol.id)
      else sections.set(symbol.owner, [symbol.id])
    }
  }
  const ids = (kind: ProjectSymbolKind) => byKind.get(kind) ?? []
  const parameters = (params: NonNullable<Document["routeParameters"]>, exact: boolean) =>
    "{ " +
    Object.keys(params)
      .sort()
      .map(
        (name) => JSON.stringify(name) + ": " + (exact ? JSON.stringify(params[name]) : "string"),
      )
      .join("; ") +
    " }"
  const authored = ids("document").flatMap(({ id, file }) => {
    if (!file || !/\.mdx?$/.test(file)) return []
    const captured = input.snapshot.files.get(file)?.text
    if (captured === undefined) return []
    const { values } = parsePageFrontmatter(captured.split("\n"), file)
    const derived = isDocumentStateDerivations(values.derivedState)
      ? values.derivedState
      : undefined
    const seed = record(values.state) && isComputeArguments(values.state) ? values.state : undefined
    return [{ id, props: values.props, state: initialDocumentState(seed, derived), derived }]
  })
  const typeOf = (type: unknown) =>
    type === "string" || type === "number" || type === "boolean" || type === "null"
      ? type
      : type === "array"
        ? "JsonValue[]"
        : "{ [key: string]: JsonValue }"
  const documentProps = authored.flatMap(({ id, props }) =>
    isDocumentProps(props)
      ? [
          `  ${JSON.stringify(id)}: { ${Object.entries(props)
            .map(
              ([name, spec]) =>
                JSON.stringify(name) +
                (spec.required === false || Object.hasOwn(spec, "default") ? "?" : "") +
                ": " +
                typeOf(spec.type) +
                (spec.nullable && spec.type !== "null" ? " | null" : ""),
            )
            .join("; ")} }`,
        ]
      : [],
  )
  const documentState = authored.flatMap(({ id, state, derived }) =>
    record(state)
      ? [
          `  ${JSON.stringify(id)}: { ${Object.entries(state)
            .map(
              ([name, initial]) =>
                (derived && Object.hasOwn(derived, name) ? "readonly " : "") +
                JSON.stringify(name) +
                ": " +
                typeOf(
                  initial === null ? "null" : Array.isArray(initial) ? "array" : typeof initial,
                ),
            )
            .join("; ")} }`,
        ]
      : [],
  )
  const moduleType = ({ file, kind }: ProjectSymbol) => {
    const source = file && input.snapshot.files.get(file)
    if (
      !file ||
      !/\.[cm]?tsx?$/.test(file) ||
      !source ||
      source.git ||
      projectResourceFile(file)?.kind !== kind
    )
      return
    const relative = posix.join(projectFromDeclarations, file)
    return `typeof import(${JSON.stringify(relative.startsWith("../") ? relative : "./" + relative)}).default`
  }
  const templateSchemas = ids("template").map((symbol) => {
    const schema = input.definition.templates?.get(symbol.id)?.schema
    return {
      id: symbol.id,
      module: moduleType(symbol),
      inputSchema: projectJsonSchema(schema, "input"),
      outputSchema: projectJsonSchema(schema, "output"),
    }
  })
  const sourceSchemas = ids("source").map((symbol) => ({
    id: symbol.id,
    module: moduleType(symbol),
    outputSchema: projectJsonSchema(
      input.definition.configuredSources?.get(symbol.id)?.recordSchema,
      "output",
    ),
  }))
  const resourceType = (schema: unknown, module: string | undefined, infer: string) =>
    schema !== undefined ? schemaType(schema) : module ? `${infer}<${module}>` : "JsonValue"
  const categories = [
    ["TemplateId", "template"],
    ["SourceId", "source"],
    ["ConnectionId", "connection"],
    ["CollectionId", "collection"],
    ["ViewId", "view"],
    ["ValueId", "value"],
    ["NavigationViewId", "navigation"],
    ["ContextKey", "context"],
    ["ComponentName", "component"],
    ["EntityId", "entity"],
    ["ExtensionId", "extension"],
  ] as const
  return [
    "// Generated from the Docs SDK public authoring view.",
    "export interface DocumentSections {",
    ...ids("document").map(({ id }) => `  ${JSON.stringify(id)}: ${union(sections.get(id) ?? [])}`),
    "}",
    "export type DocumentId = keyof DocumentSections",
    "export interface DocumentRoutes {",
    ...ids("document").map(({ id, routes }) => `  ${JSON.stringify(id)}: ${union(routes ?? [])}`),
    "}",
    "export type DocumentRoute<Id extends DocumentId = DocumentId> = DocumentRoutes[Id]",
    "export interface DocumentRouteParameters {",
    ...ids("document").flatMap(({ id, authoring }) => {
      const cases = new Set(
        (authoring ?? []).flatMap(({ params }) => (params ? [parameters(params, false)] : [])),
      )
      return cases.size ? [`  ${JSON.stringify(id)}: ${[...cases].sort().join(" | ")}`] : []
    }),
    "}",
    "export type DocumentRouteParams<Id extends keyof DocumentRouteParameters> = DocumentRouteParameters[Id]",
    "export interface RouteParametersByPath {",
    ...ids("document").flatMap(({ authoring }) =>
      (authoring ?? []).flatMap(({ route, params }) =>
        params ? [`  ${JSON.stringify(route)}: ${parameters(params, true)}`] : [],
      ),
    ),
    "}",
    "export type RouteParameters<Route extends keyof RouteParametersByPath> = RouteParametersByPath[Route]",
    "export interface DocumentAnchors {",
    ...ids("document").map(({ id, anchors }) => `  ${JSON.stringify(id)}: ${union(anchors ?? [])}`),
    "}",
    "export type DocumentAnchor<Id extends DocumentId> = DocumentAnchors[Id]",
    "export interface DocumentAuthoringByRoute {",
    ...ids("document").flatMap(({ authoring }) =>
      (authoring ?? []).map(
        ({ route, anchors, values, template }) =>
          `  ${JSON.stringify(route)}: { anchors: ${union(anchors)}; values: ${values}; template: ${JSON.stringify(template)} }`,
      ),
    ),
    "}",
    'export type RouteAnchor<Route extends keyof DocumentAuthoringByRoute> = DocumentAuthoringByRoute[Route]["anchors"]',
    'export type DocumentValues<Route extends keyof DocumentAuthoringByRoute> = DocumentAuthoringByRoute[Route]["values"]',
    'export type DocumentTemplate<Route extends keyof DocumentAuthoringByRoute> = DocumentAuthoringByRoute[Route]["template"]',
    "type RouteLink<Route extends keyof DocumentAuthoringByRoute> = Route extends keyof DocumentAuthoringByRoute ? Route | `${Route}#${RouteAnchor<Route>}` : never",
    "export type DocumentLink<Id extends DocumentId = DocumentId> = RouteLink<DocumentRoute<Id>>",
    `export type DocumentScope = ${union([...new Set(ids("document").map(({ id }) => id.slice(0, id.lastIndexOf("/"))))])}`,
    "export type SectionId<Id extends DocumentId> = DocumentSections[Id]",
    "export interface DocumentInputs {",
    ...documentProps,
    "}",
    "export type DocumentProps<Id extends keyof DocumentInputs> = DocumentInputs[Id]",
    "export interface DocumentStates {",
    ...documentState,
    "}",
    "export type DocumentState<Id extends keyof DocumentStates> = DocumentStates[Id]",
    `export type OutlineViewId = ${union(ids("outline").map(({ id }) => id))}`,
    ...categories.map(
      ([name, kind]) => `export type ${name} = ${union(ids(kind).map(({ id }) => id))}`,
    ),
    "export interface ValueResources {",
    ...ids("value").flatMap(({ id, file }) => {
      const layer = input.definition.valueLayers?.find((value) => value.file === file)
      return layer ? [`  ${JSON.stringify(id)}: ${valueType(layer.value)}`] : []
    }),
    "}",
    "export type ValueData<Id extends keyof ValueResources> = ValueResources[Id]",
    ...(templateSchemas.some(
      ({ module, inputSchema, outputSchema }) =>
        module && (inputSchema === undefined || outputSchema === undefined),
    ) || sourceSchemas.some(({ module, outputSchema }) => module && outputSchema === undefined)
      ? [
          "type DeclaredData<Value> = unknown extends Value ? JsonValue : Value",
          "type TemplateSchema<Definition> = Definition extends { schema?: infer Schema } ? NonNullable<Schema> : never",
          'type RuntimeTemplateInput<Definition> = TemplateSchema<Definition> extends { "~standard": { types?: { input: infer Input } } } ? DeclaredData<Input> : JsonValue',
          'type RuntimeTemplateData<Definition> = Definition extends import("@docs-sdk-dev/core/authoring").TemplateDefinition<infer Data> ? DeclaredData<Data> : JsonValue',
          'type RuntimeSourceData<Definition> = Definition extends import("@docs-sdk-dev/core/sources").SourceInstance<infer Data> ? DeclaredData<Data> : JsonValue',
        ]
      : []),
    "export interface TemplateInputs {",
    ...templateSchemas.map(
      ({ id, inputSchema, module }) =>
        `  ${JSON.stringify(id)}: ${resourceType(inputSchema, module, "RuntimeTemplateInput")}`,
    ),
    "}",
    "export type TemplateInput<Id extends keyof TemplateInputs> = TemplateInputs[Id]",
    "export interface TemplateOutputs {",
    ...templateSchemas.map(
      ({ id, outputSchema, module }) =>
        `  ${JSON.stringify(id)}: ${resourceType(outputSchema, module, "RuntimeTemplateData")}`,
    ),
    "}",
    "export type TemplateData<Id extends keyof TemplateOutputs> = TemplateOutputs[Id]",
    "export interface SourceOutputs {",
    ...sourceSchemas.map(
      ({ id, outputSchema, module }) =>
        `  ${JSON.stringify(id)}: ${resourceType(outputSchema, module, "RuntimeSourceData")}`,
    ),
    "}",
    "export type SourceData<Id extends keyof SourceOutputs> = SourceOutputs[Id]",
    "export interface DocumentSourceBindings {",
    ...ids("document").flatMap(({ authoring }) =>
      (authoring ?? []).flatMap(({ route, bindings }) =>
        bindings?.length
          ? [
              `  ${JSON.stringify(route)}: ${[
                ...new Set(
                  bindings.map(
                    ({ source, record }) =>
                      `{ source: ${JSON.stringify(source)}; record: ${JSON.stringify(record)} }`,
                  ),
                ),
              ].join(" | ")}`,
            ]
          : [],
      ),
    ),
    "}",
    "export type DocumentSourceBinding<Route extends keyof DocumentSourceBindings> = DocumentSourceBindings[Route]",
    'export type DocumentSourceData<Route extends keyof DocumentSourceBindings> = SourceData<DocumentSourceBinding<Route>["source"]>',
    "export interface ContextValues {",
    ...ids("context").map(
      ({ id, values }) =>
        `  ${JSON.stringify(id)}: ${values?.length ? union(values) : "JsonValue"}`,
    ),
    "}",
    "export type ContextValue<Key extends ContextKey> = ContextValues[Key]",
    "export interface Dimensions {",
    ...ids("dimension").map(
      ({ id, values }) => `  ${JSON.stringify(id)}: ${values?.length ? union(values) : "string"}`,
    ),
    "}",
    "export type DimensionName = keyof Dimensions",
    "export type DimensionValue<Name extends DimensionName> = Dimensions[Name]",
    "export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }",
    "export interface Components {",
    ...ids("component").map(({ id, props, componentSchema }) => {
      if (componentSchema !== undefined)
        return `  ${JSON.stringify(id)}: ${schemaType(componentSchema)}`
      const fields = Object.entries(props ?? {}).map(
        ([name, prop]) =>
          JSON.stringify(name) +
          (prop.required ? "" : "?") +
          ": " +
          (prop.values ? union(prop.values) : prop.type === "json" ? "JsonValue" : prop.type),
      )
      return `  ${JSON.stringify(id)}: { ${fields.join("; ")} }`
    }),
    "}",
    "export type ComponentProps<Name extends keyof Components> = Components[Name]",
    "",
  ].join("\n")
}

export async function writeProjectDeclarations(path: string, declarations: string) {
  if (
    (await readFile(path, "utf8").catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error
    })) === declarations
  )
    return
  const pending = path + "." + randomUUID()
  await mkdir(dirname(path), { recursive: true })
  try {
    await writeFile(pending, declarations, { flag: "wx" })
    await rename(pending, path)
  } finally {
    await rm(pending, { force: true })
  }
}
