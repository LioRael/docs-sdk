import { readFileSync } from "node:fs"
import ts from "typescript"
import { isMap, isScalar, isSeq, LineCounter, parseDocument, type Node as YamlNode } from "yaml"
import { defineCollection, defineTemplate, DocsError, markdown, type Context, type EntityInput, type Provenance,
  type ReadSource } from "@docs-sdk-dev/core"

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
export const extractor = { name: "@docs-sdk-dev/openapi", version }

export interface LineRange { start: number; end: number }
export interface Field { name: string; type: string; required: boolean; description: string; range: LineRange }
export interface Schema { name: string; type: string; fields: Field[]; range: LineRange }
export interface Parameter { name: string; in: string; type: string; required: boolean; description: string }
export interface Response { status: string; description: string; schema?: string }
export interface ApiOperation {
  operationId: string
  method: string
  path: string
  summary: string
  description: string
  parameters: Parameter[]
  requestBody?: { required: boolean; contentType: string; schema: string }
  responses: Response[]
  range: LineRange
}
export interface ApiSpec { source: string; revision: string; title: string; version: string; operations: ApiOperation[]; schemas: Schema[] }

const methods = ["get", "put", "post", "delete", "patch", "head", "options", "trace"]
type Json = Record<string, any>

const escapeKey = (key: string) => key.replaceAll("~", "~0").replaceAll("/", "~1")

/** JSON pointer (`/paths/~1components/get`) → 1-based line range of the value, from TypeScript's JSON parser. */
function jsonRanges(source: string, text: string) {
  const file = ts.parseJsonText(source, text)
  const map = new Map<string, LineRange>()
  const line = (position: number) => file.getLineAndCharacterOfPosition(position).line + 1
  function visit(node: ts.Node, pointer: string) {
    map.set(pointer, { start: line(node.getStart(file)), end: line(node.getEnd()) })
    if (ts.isObjectLiteralExpression(node)) for (const property of node.properties) {
      if (ts.isPropertyAssignment(property) && (ts.isStringLiteral(property.name) || ts.isIdentifier(property.name)))
        visit(property.initializer, `${pointer}/${escapeKey(property.name.text)}`)
    } else if (ts.isArrayLiteralExpression(node)) node.elements.forEach((element, index) => visit(element, `${pointer}/${index}`))
  }
  const root = file.statements[0]?.expression
  if (root) visit(root, "")
  return map
}

/** The same pointer map for YAML. A mapping value's range starts at its key, matching where a reader looks for it. */
function yamlRanges(root: YamlNode | null, counter: LineCounter) {
  const map = new Map<string, LineRange>()
  const line = (offset: number) => counter.linePos(offset).line
  // A block value's end offset sits after its trailing newline; step back so the range ends on its last line.
  const range = (start: number, end: number) => ({ start: line(start), end: line(Math.max(start, end - 1)) })
  function visit(node: unknown, pointer: string, start?: number) {
    const own = (node as YamlNode | null)?.range
    if (own) map.set(pointer, range(start ?? own[0], own[1]))
    if (isMap(node)) for (const pair of node.items) {
      const key = isScalar(pair.key) ? pair.key.value : pair.key
      if (typeof key !== "string" && typeof key !== "number") continue
      visit(pair.value, `${pointer}/${escapeKey(String(key))}`, isScalar(pair.key) ? pair.key.range?.[0] : undefined)
    } else if (isSeq(node)) node.items.forEach((item, index) => visit(item, `${pointer}/${index}`))
  }
  visit(root, "")
  return map
}

/** `.yaml` and `.yml` sources are YAML; everything else is JSON. */
function parseSpec(source: string, text: string): { spec: Json; lines: Map<string, LineRange> } {
  if (/\.ya?ml$/i.test(source)) {
    const counter = new LineCounter()
    const document = parseDocument(text, { lineCounter: counter, prettyErrors: false, uniqueKeys: true })
    const [error] = document.errors
    if (error) throw new DocsError("DOCS_OPENAPI_INVALID", `Expected an OpenAPI document in YAML: ${error.message}`,
      { source, line: counter.linePos(error.pos[0]).line })
    const spec = document.toJS({ maxAliasCount: 100 }) as unknown
    if (!spec || typeof spec !== "object" || Array.isArray(spec))
      throw new DocsError("DOCS_OPENAPI_INVALID", "Expected an OpenAPI document: the YAML root is not a mapping.", { source })
    return { spec: spec as Json, lines: yamlRanges(document.contents, counter) }
  }
  let spec: Json
  try { spec = JSON.parse(text) } catch (error) {
    throw new DocsError("DOCS_OPENAPI_INVALID", `Expected an OpenAPI document in JSON: ${(error as Error).message}`, { source })
  }
  return { spec, lines: jsonRanges(source, text) }
}

/**
 * Read an OpenAPI 3 document in JSON, or in YAML when the source ends in `.yaml` or `.yml`. Operations keep document
 * order; local `#/components/schemas/<Name>` references resolve to schema names. Other references are reported rather
 * than guessed.
 */
export async function extractOpenApi(read: ReadSource, source: string): Promise<ApiSpec> {
  const { text, revision } = await read(source)
  const { spec, lines } = parseSpec(source, text)
  if (typeof spec.openapi !== "string" || !spec.openapi.startsWith("3."))
    throw new DocsError("DOCS_OPENAPI_INVALID", "Expected an OpenAPI 3 document with an openapi version field.", { source })
  const at = (pointer: string) => lines.get(pointer) ?? { start: 1, end: 1 }

  function typeOf(schema: Json | undefined, pointer: string): string {
    if (!schema) return "unknown"
    if (typeof schema.$ref === "string") {
      const match = /^#\/components\/schemas\/([^/]+)$/.exec(schema.$ref)
      if (!match) throw new DocsError("DOCS_OPENAPI_REF", `Only local schema references are supported, not ${schema.$ref}.`, { source, line: at(pointer).start })
      if (!spec.components?.schemas?.[match[1]!]) throw new DocsError("DOCS_OPENAPI_REF", `Unknown schema ${schema.$ref}.`, { source, line: at(pointer).start })
      return match[1]!
    }
    if (schema.type === "array") return `${typeOf(schema.items, `${pointer}/items`)}[]`
    return typeof schema.type === "string" ? schema.type : Array.isArray(schema.type) ? schema.type.join(" | ") : "object"
  }

  const operations: ApiOperation[] = []
  for (const [path, item] of Object.entries<Json>(spec.paths ?? {})) {
    for (const method of methods) {
      const operation = item[method] as Json | undefined
      if (!operation) continue
      const pointer = `/paths/${escapeKey(path)}/${method}`
      if (typeof operation.operationId !== "string" || !operation.operationId)
        throw new DocsError("DOCS_OPENAPI_INVALID", `${method.toUpperCase()} ${path} needs an operationId for a stable identity.`, { source, line: at(pointer).start })
      const body = operation.requestBody?.content as Json | undefined
      const [contentType, media] = Object.entries<Json>(body ?? {})[0] ?? []
      operations.push({
        operationId: operation.operationId, method: method.toUpperCase(), path,
        summary: operation.summary ?? "", description: operation.description ?? "",
        parameters: [...item.parameters ?? [], ...operation.parameters ?? []].map((parameter: Json, index: number) => ({
          name: parameter.name, in: parameter.in, type: typeOf(parameter.schema, `${pointer}/parameters/${index}/schema`),
          required: parameter.required === true, description: parameter.description ?? "" })),
        ...(contentType ? { requestBody: { required: operation.requestBody.required === true, contentType,
          schema: typeOf(media!.schema, `${pointer}/requestBody/content/${escapeKey(contentType)}/schema`) } } : {}),
        responses: Object.entries<Json>(operation.responses ?? {}).map(([status, response]) => {
          const [type, content] = Object.entries<Json>(response.content ?? {})[0] ?? []
          return { status, description: response.description ?? "",
            ...(type ? { schema: typeOf(content!.schema, `${pointer}/responses/${status}/content/${escapeKey(type)}/schema`) } : {}) }
        }),
        range: at(pointer),
      })
    }
  }
  const schemas = Object.entries<Json>(spec.components?.schemas ?? {}).map(([name, schema]): Schema => {
    const required = new Set<string>(schema.required ?? [])
    const pointer = `/components/schemas/${escapeKey(name)}`
    return { name, type: typeOf({ ...schema, $ref: undefined }, pointer), range: at(pointer),
      fields: Object.entries<Json>(schema.properties ?? {}).map(([field, property]) => ({
        name: field, type: typeOf(property, `${pointer}/properties/${escapeKey(field)}`), required: required.has(field),
        description: property.description ?? "", range: at(`${pointer}/properties/${escapeKey(field)}`) })) }
  })
  return { source, revision, title: spec.info?.title ?? source, version: spec.info?.version ?? "", operations, schemas }
}

/** Schema names an operation refers to, without array markers. */
export const schemasOf = (operation: ApiOperation) => [...new Set([operation.requestBody?.schema, ...operation.responses.map(response => response.schema)]
  .filter((name): name is string => !!name).map(name => name.replace(/(\[\])+$/, "")))]

/** Entities for one operation and the schemas it uses. IDs: api:<scope>/<operationId>, schema:<scope>/<Name>, field:<scope>/<Name>#<field>. */
export function apiEntities(spec: ApiSpec, operation: ApiOperation, options: { scope: string; context?: Context }) {
  const context = options.context ?? {}
  const at = (range: LineRange, symbol: string): Provenance =>
    ({ source: spec.source, revision: spec.revision, symbol, range, extractor, evidence: "extracted" })
  const schemaId = (name: string) => `schema:${options.scope}/${name}`
  const known = new Map(spec.schemas.map(schema => [schema.name, schema]))
  const used = schemasOf(operation).filter(name => known.has(name))
  const { range, ...data } = operation
  const id = `api:${options.scope}/${operation.operationId}`
  const entities: EntityInput[] = [{
    id, type: "api", context, data, provenance: [at(range, `${operation.method} ${operation.path}`)],
    relations: [
      ...(operation.requestBody && known.has(operation.requestBody.schema.replace(/(\[\])+$/, ""))
        ? [{ type: "requires" as const, target: schemaId(operation.requestBody.schema.replace(/(\[\])+$/, "")), evidence: "extracted" as const }] : []),
      ...used.filter(name => name !== operation.requestBody?.schema.replace(/(\[\])+$/, ""))
        .map(name => ({ type: "references" as const, target: schemaId(name), evidence: "extracted" as const })),
    ],
  }]
  for (const name of used) {
    const schema = known.get(name)!
    entities.push({ id: schemaId(name), type: "schema", context, provenance: [at(schema.range, name)],
      data: { name, type: schema.type, required: schema.fields.filter(field => field.required).map(field => field.name) },
      relations: schema.fields.map((field, order) => ({ type: "contains" as const, target: `field:${options.scope}/${name}#${field.name}`,
        evidence: "extracted" as const, order })) })
    for (const { range: fieldRange, ...field } of schema.fields)
      entities.push({ id: `field:${options.scope}/${name}#${field.name}`, type: "field", context, data: field,
        provenance: [at(fieldRange, `${name}.${field.name}`)] })
  }
  return { id, schemas: used.map(schemaId), entities }
}

const cell = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ")
const table = (head: string[], rows: string[][]) =>
  [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map(row => `| ${row.map(cell).join(" | ")} |`)].join("\n")
const kebab = (text: string) => text.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase()

type Page = { spec: ApiSpec; operation: ApiOperation; scope: string; api: string; schemas: string[] }

const template = defineTemplate<Page>({
  id: "api-reference", source: "@docs-sdk-dev/openapi", revision: version,
  sections: [
    { id: "overview", required: true, build: ({ data }) => ({
      ...markdown([data.operation.description || data.operation.summary, "```http\n" + `${data.operation.method} ${data.operation.path}` + "\n```"]
        .filter(Boolean).join("\n\n"), data.spec.source), derivedFrom: [data.api] }) },
    { id: "parameters", title: "Parameters", build: ({ data }) => data.operation.parameters.length ? {
      ...markdown(table(["Name", "In", "Type", "Required", "Description"], data.operation.parameters.map(parameter =>
        [`\`${parameter.name}\``, parameter.in, `\`${parameter.type}\``, parameter.required ? "Yes" : "No", parameter.description])), data.spec.source),
      derivedFrom: [data.api] } : null },
    { id: "request", title: "Request body", build: ({ data }) => {
      const body = data.operation.requestBody
      const schema = body && data.spec.schemas.find(item => item.name === body.schema)
      if (!body) return null
      const lines = [`\`${body.contentType}\`, ${body.required ? "required" : "optional"}: \`${body.schema}\`.`]
      if (schema) lines.push(table(["Field", "Type", "Required", "Description"], schema.fields.map(field =>
        [`\`${field.name}\``, `\`${field.type}\``, field.required ? "Yes" : "No", field.description])))
      return { ...markdown(lines.join("\n\n"), data.spec.source), derivedFrom: [data.api, ...schema ? [`schema:${data.scope}/${schema.name}`] : []] }
    } },
    { id: "responses", title: "Responses", required: true, build: ({ data }) => ({
      ...markdown(table(["Status", "Description", "Body"], data.operation.responses.map(response =>
        [`\`${response.status}\``, response.description, response.schema ? `\`${response.schema}\`` : ""])), data.spec.source),
      derivedFrom: [data.api, ...data.schemas] }) },
  ],
})

/**
 * One reference page per operation, in document order. Page IDs are the kebab-case operationId; titles are the
 * operation summary. Entries carry the api, schema and field entities, so pages, search and contracts share them.
 */
export function apiReference(options: { id: string; scope: string; spec: string; source?: string; templateConfig?: string;
  context?: Context }, read: ReadSource) {
  return defineCollection({
    id: options.id, scope: options.scope, template, templateConfig: options.templateConfig, source: options.source ?? options.spec,
    async load() {
      const spec = await extractOpenApi(read, options.spec)
      return spec.operations.map(operation => {
        const extracted = apiEntities(spec, operation, { scope: options.scope, context: options.context })
        return { id: kebab(operation.operationId), title: operation.summary || operation.operationId, source: options.spec,
          ...(options.context && Object.keys(options.context).length ? { dimensions: options.context } : {}),
          data: { spec, operation, scope: options.scope, api: extracted.id, schemas: extracted.schemas }, entities: extracted.entities }
      })
    },
  })
}
