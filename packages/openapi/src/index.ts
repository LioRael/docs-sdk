import { defineSource, readDimensionData } from "@docs-sdk-dev/core/sources"
import { parseContentMarkdown } from "@docs-sdk-dev/core/content"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import metadata from "../package.json" with { type: "json" }
import ts from "typescript"
import { isMap, isScalar, isSeq, LineCounter, parseDocument, type Node as YamlNode } from "yaml"
import {
  codeSampleBlocks,
  codeSampleLanguages,
  type CodeSampleLanguage,
  type DeclaredCodeSample,
} from "./samples.js"
import { requestPanel, requestPanelWidget, type RequestPanelText } from "./request-panel.js"
export {
  canTryOperation,
  requestPanel,
  requestPanelWidget,
  type RequestPanel,
  type RequestPanelCredential,
  type RequestPanelParameter,
  type RequestPanelText,
} from "./request-panel.js"
export { codeSampleLanguages, type CodeSampleLanguage, type DeclaredCodeSample } from "./samples.js"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import {
  canonicalJson,
  DocsError,
  fromJsonSchema,
  inlineCode,
  markdown,
  type Context,
  type EntityInput,
  type Provenance,
  type ReadSource,
} from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"

const { version } = metadata
export const extractor = { name: metadata.name, version }

export interface LineRange {
  start: number
  end: number
}
interface RequiredSource {
  source: string
  revision: string
  pointer: string
  range: LineRange
}
/** `source` and `revision` name the file the field is declared in: a field inherited through `allOf` may come from another file. */
export interface Field {
  name: string
  type: string
  schemaReferences?: string[]
  required: boolean
  requiredSources?: RequiredSource[]
  description: string
  deprecated?: true
  source: string
  revision: string
  range: LineRange
}
/** `source` and `revision` name the file the schema is declared in, which may be another file the spec refers to. */
export interface Schema {
  name: string
  aliases?: RequiredSource[]
  schemaReferences?: string[]
  source: string
  revision: string
  type: string
  fields: Field[]
  range: LineRange
}
/** `deprecated` is present only when the spec marks it, so unmarked facts keep their data and revisions. */
interface NamedValue extends Examples {
  name: string
  type: string
  schemaReferences?: string[]
  contentType?: string
  required: boolean
  description: string
  deprecated?: true
}
export interface Parameter extends NamedValue {
  in: string
}
/** A named example payload. `name` is the key in `examples`, or `example` for the single `example` field. */
export interface Example {
  name: string
  summary?: string
  value: unknown
}
/** A payload URI and the project-relative document against which a relative URI is resolved. */
export interface ExternalExample {
  name: string
  summary?: string
  externalValue: string
  source: string
}
interface Examples {
  examples?: Example[]
  externalExamples?: ExternalExample[]
}
export interface MediaType extends Examples {
  contentType: string
  schema: string
  schemaReferences?: string[]
}
export type ResponseHeader = NamedValue
export interface Response extends Examples {
  status: string
  description: string
  contentType?: string
  schema?: string
  schemaReferences?: string[]
  alternatives?: MediaType[]
  headers?: ResponseHeader[]
}
/** A security scheme an operation requires. `label` describes it for readers, e.g. "HTTP bearer" or "API key in header `X-Key`". */
export interface SecurityScheme {
  name: string
  type: string
  label: string
  scopes: string[]
  /** For an API key: where it goes (`header`, `query` or `cookie`) and the parameter that carries it. */
  in?: string
  parameter?: string
}
export interface ApiOperation {
  operationId: string
  method: string
  path: string
  summary: string
  description: string
  deprecated?: true
  /** The operation's tags, in spec order; absent when it has none. */
  tags?: string[]
  /**
   * How to authenticate, when the spec says: any one of the alternatives, each needing all of its schemes. An empty
   * list means the operation needs none. Absent when neither the operation nor the document declares `security`.
   */
  security?: SecurityScheme[][]
  parameters: Parameter[]
  requestBody?: MediaType & { required: boolean; alternatives?: MediaType[] }
  responses: Response[]
  range: LineRange
  /** The operation declaration when it is outside the entry document. */
  declaration?: { source: string; revision: string }
  /** Declarations the operation reached through references, including Path Item mount points. */
  components: { source: string; revision: string; pointer: string; range: LineRange }[]
  /** The first server URL that applies (operation, then path, then document), with variables at their defaults. */
  server?: string
  /** Request samples the spec declares with `x-codeSamples`, in order. */
  codeSamples?: DeclaredCodeSample[]
}
export interface ApiSpec {
  gitSources?: Record<string, NonNullable<Provenance["git"]>>
  source: string
  revision: string
  title: string
  version: string
  operations: ApiOperation[]
  schemas: Schema[]
}

const methods = ["get", "put", "post", "delete", "patch", "head", "options", "trace"]
/** A parsed spec node. Specs are untrusted input, so every field is read as `unknown` and narrowed where it is used. */
type Json = Record<string, unknown>
const mapping = (value: unknown): value is Json =>
  !!value && typeof value === "object" && !Array.isArray(value)
const isList = (value: unknown): value is unknown[] => Array.isArray(value)
const schemaValue = (value: unknown): value is Json | boolean =>
  typeof value === "boolean" || mapping(value)
/** The mapping a node is read as where one is expected. Any other value has no fields to read. */
const mappingOf = (value: unknown): Json => (mapping(value) ? value : {})
/** The entries of a node, as `Object.entries` lists them, or none when the node is absent. */
const entries = (value: unknown): [string, unknown][] => Object.entries(value ?? {})
/** A member of a mapping or a list, as a JSON pointer step reads it. Other values have no members. */
const member = (value: unknown, key: string): unknown =>
  value !== null && typeof value === "object" ? (value as Json)[key] : undefined
/** A text field, or the fallback when it is absent or not text. */
/** Text from a spec field. YAML reads unquoted values such as `version: 1.0` as numbers or booleans, so keep their text. */
const text = (value: unknown, fallback = "") =>
  typeof value === "string"
    ? value
    : typeof value === "number" || typeof value === "boolean"
      ? String(value)
      : fallback
const deprecated = (value: unknown) =>
  mapping(value) && value.deprecated === true ? { deprecated: true as const } : {}

const escapeKey = (key: string) => key.replaceAll("~", "~0").replaceAll("/", "~1")

/** JSON pointer (`/paths/~1components/get`) → 1-based line range of the value, from TypeScript's JSON parser. */
function jsonRanges(source: string, text: string) {
  const file = ts.parseJsonText(source, text)
  const map = new Map<string, LineRange>()
  const line = (position: number) => file.getLineAndCharacterOfPosition(position).line + 1
  function visit(node: ts.Node, pointer: string) {
    map.set(pointer, { start: line(node.getStart(file)), end: line(node.getEnd()) })
    if (ts.isObjectLiteralExpression(node))
      for (const property of node.properties) {
        if (
          ts.isPropertyAssignment(property) &&
          (ts.isStringLiteral(property.name) || ts.isIdentifier(property.name))
        )
          visit(property.initializer, `${pointer}/${escapeKey(property.name.text)}`)
      }
    else if (ts.isArrayLiteralExpression(node))
      node.elements.forEach((element, index) => visit(element, `${pointer}/${index}`))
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
  const range = (start: number, end: number) => ({
    start: line(start),
    end: line(Math.max(start, end - 1)),
  })
  function visit(node: unknown, pointer: string, start?: number) {
    const own = (node as YamlNode | null)?.range
    if (own) map.set(pointer, range(start ?? own[0], own[1]))
    if (isMap(node))
      for (const pair of node.items) {
        const key = isScalar(pair.key) ? pair.key.value : pair.key
        if (typeof key !== "string" && typeof key !== "number") continue
        visit(
          pair.value,
          `${pointer}/${escapeKey(String(key))}`,
          isScalar(pair.key) ? pair.key.range?.[0] : undefined,
        )
      }
    else if (isSeq(node)) node.items.forEach((item, index) => visit(item, `${pointer}/${index}`))
  }
  visit(root, "")
  return map
}

/** `.yaml` and `.yml` sources are YAML; everything else is JSON. */
function parseSpec(source: string, text: string): { spec: unknown; lines: Map<string, LineRange> } {
  if (/\.ya?ml$/i.test(source)) {
    const counter = new LineCounter()
    const document = parseDocument(text, {
      lineCounter: counter,
      prettyErrors: false,
      uniqueKeys: true,
    })
    const [error] = document.errors
    if (error)
      throw new DocsError(
        "DOCS_OPENAPI_INVALID",
        `Expected an OpenAPI document in YAML: ${error.message}`,
        { source, line: counter.linePos(error.pos[0]).line },
      )
    const spec = document.toJS({ maxAliasCount: 100 }) as unknown
    return { spec, lines: yamlRanges(document.contents, counter) }
  }
  let spec: unknown
  try {
    spec = JSON.parse(text)
  } catch (error) {
    throw new DocsError(
      "DOCS_OPENAPI_INVALID",
      `Expected an OpenAPI document in JSON: ${(error as Error).message}`,
      { source },
    )
  }
  return { spec, lines: jsonRanges(source, text) }
}

type Loaded = { source: string; revision: string; spec: unknown; lines: Map<string, LineRange> }
const unescapeKey = (key: string) => key.replaceAll("~1", "/").replaceAll("~0", "~")
const valueAt = (file: Loaded, pointer: string) =>
  pointer
    .split("/")
    .slice(1)
    .map(unescapeKey)
    .reduce<unknown>((value, key) => member(value, key), file.spec)

/** A relative file reference resolved against the file containing it. URLs, absolute paths and paths leaving the project are refused. */
function referencedFile(from: string, path: string) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith("/")) return undefined
  const absolute = from.startsWith("/")
  const parts: string[] = []
  const directory = from.slice(0, from.lastIndexOf("/") + 1)
  for (const part of (directory + path).split("/")) {
    if (!part || part === ".") continue
    if (part === "..") {
      if (!parts.length && !absolute) return undefined
      parts.pop()
    } else parts.push(part)
  }
  const resolved = (absolute ? "/" : "") + parts.join("/")
  return (resolved || ".") + (path.endsWith("/") && resolved !== "/" ? "/" : "")
}

/**
 * Read an OpenAPI 3 document in JSON, or in YAML when the source ends in `.yaml` or `.yml`. Operations keep document
 * order. Schema references resolve to schema names: `#/components/schemas/<Name>` in the same file, the same pointer in
 * another project file (`schemas.yaml#/components/schemas/<Name>`), or a whole file that is one schema
 * (`schemas/Pet.yaml`, named after the file). Paths are relative to the file holding the reference, and each schema
 * records the file it came from. Parameters, responses and request bodies may likewise refer to
 * `#/components/{parameters,responses,requestBodies,headers}/<Name>`, here or in another file, or to standalone component files. Two different schemas with one
 * name, and other references, are reported rather than guessed.
 */
export async function extractOpenApi(read: ReadSource, source: string): Promise<ApiSpec> {
  const files = new Map<string, Loaded>()
  const gitSources = new Map<string, NonNullable<Provenance["git"]>>()
  const failed = new Map<string, string>()
  const load = async (path: string) => {
    const { text, revision, git } = await read(path)
    const file = { source: path, revision, ...parseSpec(path, text) }
    files.set(path, file)
    if (git) gitSources.set(path, git)
    return file
  }
  const root = await load(source)
  const document = root.spec
  if (
    !mapping(document) ||
    typeof document.openapi !== "string" ||
    !document.openapi.startsWith("3.")
  )
    throw new DocsError(
      "DOCS_OPENAPI_INVALID",
      "Expected an OpenAPI 3 document with an openapi version field.",
      { source },
    )
  const spec = document

  // Load every project file the documents refer to, transitively, so resolution below stays synchronous. A file that
  // cannot be loaded is reported only if a schema reference actually reaches it.
  const pending = [root]
  while (pending.length) {
    const file = pending.pop()!
    const paths: string[] = []
    const walk = (value: unknown) => {
      if (Array.isArray(value)) value.forEach(walk)
      else if (value && typeof value === "object")
        for (const [key, item] of Object.entries(value)) {
          if (key !== "$ref") walk(item)
          else if (typeof item === "string" && !item.startsWith("#")) {
            const path = referencedFile(file.source, item.split("#")[0]!)
            if (path) paths.push(path)
          }
        }
    }
    walk(file.spec)
    for (const path of paths)
      if (!files.has(path) && !failed.has(path)) {
        try {
          pending.push(await load(path))
        } catch (error) {
          failed.set(path, (error as Error).message)
        }
      }
  }

  const openApi30 = document.openapi.startsWith("3.0.")
  const named = new Map<string, { file: Loaded; pointer: string }>()
  const order: string[] = []
  const rangeIn = (file: Loaded, pointer: string) => file.lines.get(pointer) ?? { start: 1, end: 1 }

  type Located<Value = unknown> = { value: Value; pointer: string; file: Loaded }
  /** The file and pointer a `$ref` names, relative to the file holding it. */
  function follow(ref: string, file: Loaded, pointer: string) {
    const location = { source: file.source, line: rangeIn(file, pointer).start }
    const hash = ref.indexOf("#")
    const path = hash === -1 ? ref : ref.slice(0, hash)
    let fragment: string
    try {
      fragment = hash === -1 ? "" : decodeURIComponent(ref.slice(hash + 1))
    } catch {
      throw new DocsError("DOCS_OPENAPI_REF", "Invalid URI reference fragment.", location)
    }
    let target = file
    if (path) {
      const resolved = referencedFile(file.source, path)
      if (!resolved)
        throw new DocsError(
          "DOCS_OPENAPI_REF",
          `Only references to files inside the project are supported, not ${ref}.`,
          location,
        )
      const loaded = files.get(resolved)
      if (!loaded)
        throw new DocsError(
          "DOCS_OPENAPI_REF",
          `Cannot read ${resolved} for ${ref}: ${failed.get(resolved)}`,
          location,
        )
      target = loaded
    }
    return { target, path, fragment, location }
  }

  /** Follow a named component or a standalone component file, keeping each declaration as evidence. */
  let reached: ApiOperation["components"] = []
  function component(value: unknown, pointer: string, file: Loaded, kind: string): Located {
    const seen = new Set<string>()
    while (mapping(value) && typeof value.$ref === "string") {
      const ref = value.$ref
      const { target, path, fragment, location } = follow(ref, file, pointer)
      if ((fragment || !path) && !new RegExp(`^/components/${kind}/[^/]+$`).test(fragment))
        throw new DocsError(
          "DOCS_OPENAPI_REF",
          `Expected a reference to #/components/${kind}/<Name> or a standalone file, not ${ref}.`,
          location,
        )
      const key = JSON.stringify([target.source, fragment])
      if (seen.has(key) || seen.size === 32)
        throw new DocsError(
          "DOCS_OPENAPI_REF",
          `Circular or excessively nested ${kind} reference.`,
          location,
        )
      seen.add(key)
      const next = valueAt(target, fragment)
      if (!mapping(next))
        throw new DocsError("DOCS_OPENAPI_REF", `Unknown ${kind} ${ref}.`, location)
      value = next
      pointer = fragment
      file = target
      if (!reached.some((item) => item.source === file.source && item.pointer === pointer))
        reached.push({
          source: file.source,
          revision: file.revision,
          pointer,
          range: rangeIn(file, pointer),
        })
    }
    return { value, pointer, file }
  }
  /** A resolved component read as the mapping it should be. */
  const fieldsAt = (located: Located): Located<Json> => ({
    ...located,
    value: mappingOf(located.value),
  })

  const aliases = new Map<string, RequiredSource[]>()
  function register(
    name: string,
    file: Loaded,
    pointer: string,
    at: { source: string; line: number },
  ) {
    // A component often re-exports a whole file of the same name. Give both addresses one model identity
    // only when the declaration is a pure reference. Preserve both declarations as evidence.
    const visited = new Set<string>()
    let value = valueAt(file, pointer)
    while (
      value &&
      typeof value === "object" &&
      "$ref" in value &&
      typeof value.$ref === "string" &&
      (openApi30 || Object.keys(value).length === 1)
    ) {
      const next = follow(value.$ref, file, pointer)
      if (referenceName(next.target, next.path, next.fragment) !== name) break
      const key = JSON.stringify([file.source, pointer])
      if (visited.has(key))
        throw new DocsError("DOCS_OPENAPI_REF", `Circular schema alias ${name}.`, next.location)
      visited.add(key)
      const sites = aliases.get(name) ?? []
      if (!sites.some((site) => site.source === file.source && site.pointer === pointer))
        sites.push({
          source: file.source,
          revision: file.revision,
          pointer,
          range: rangeIn(file, pointer),
        })
      aliases.set(name, sites)
      file = next.target
      pointer = next.fragment
      value = valueAt(file, pointer)
      if (!schemaValue(value))
        throw new DocsError("DOCS_OPENAPI_REF", `Unknown schema ${name}.`, next.location)
    }
    const existing = named.get(name)
    if (!existing) {
      named.set(name, { file, pointer })
      order.push(name)
    } else if (existing.file !== file || existing.pointer !== pointer)
      throw new DocsError(
        "DOCS_OPENAPI_REF",
        `Two different schemas are named ${name}: ${existing.file.source}#${existing.pointer} and ${file.source}#${pointer}.`,
        at,
      )
    return name
  }

  function referenceName(target: Loaded, path: string, fragment: string) {
    const match = /^\/components\/schemas\/([^/]+)$/.exec(fragment)
    return match
      ? unescapeKey(match[1]!)
      : !fragment && path
        ? target.source
            .split("/")
            .at(-1)!
            .replace(/\.(?:json|ya?ml)$/i, "")
        : undefined
  }

  for (const name of Object.keys(member(spec.components, "schemas") ?? {}))
    register(name, root, `/components/schemas/${escapeKey(name)}`, { source, line: 1 })

  function schemaName(ref: string, pointer: string, file: Loaded) {
    const { target, path, fragment, location } = follow(ref, file, pointer)
    const name = referenceName(target, path, fragment)
    if (name === undefined)
      throw new DocsError(
        "DOCS_OPENAPI_REF",
        `Only schema references (#/components/schemas/<Name>, or a whole file) are supported, not ${ref}.`,
        location,
      )
    const value = valueAt(target, fragment)
    if (!schemaValue(value))
      throw new DocsError("DOCS_OPENAPI_REF", `Unknown schema ${ref}.`, location)
    return register(name, target, fragment, location)
  }

  // Keep reference discovery independent of the shorthand type shown in tables. Several schema keywords can
  // apply together, and "object" alone says nothing about the models used by its properties or dictionary values.
  function referencesOf(schema: unknown, pointer: string, file: Loaded, includeProperties = true) {
    const names = new Set<string>()
    // A list has no schema keywords, so only a mapping can refer to anything.
    function visit(value: unknown, at: string, properties: boolean) {
      if (!mapping(value)) return
      if (typeof value.$ref === "string") {
        names.add(schemaName(value.$ref, at, file))
        if (openApi30) return
      }
      for (const key of ["allOf", "oneOf", "anyOf"]) {
        const members = value[key]
        if (isList(members))
          members.forEach((member, i) => visit(member, at + "/" + key + "/" + i, true))
      }
      if (!openApi30 && isList(value.prefixItems))
        value.prefixItems.forEach((member, i) => visit(member, at + "/prefixItems/" + i, true))
      visit(value.items, at + "/items", true)
      if (properties)
        for (const [name, property] of entries(value.properties))
          visit(property, at + "/properties/" + escapeKey(name), true)
      if (!openApi30)
        for (const [pattern, property] of entries(value.patternProperties))
          visit(property, at + "/patternProperties/" + escapeKey(pattern), true)
      visit(value.additionalProperties, at + "/additionalProperties", true)
    }
    visit(schema, pointer, includeProperties)
    return [...names]
  }

  function typeOf(schema: unknown, pointer: string, file = root): string {
    if (typeof schema === "boolean") {
      if (openApi30)
        throw new DocsError(
          "DOCS_OPENAPI_INVALID",
          "Boolean schemas require OpenAPI 3.1 or later.",
          { source: file.source, line: rangeIn(file, pointer).start },
        )
      return schema ? "any" : "never"
    }
    if (!schema) return "unknown"
    // A list has no schema keywords, so it reads as an object without constraints.
    if (isList(schema)) return "object"
    if (!mapping(schema))
      throw new DocsError("DOCS_OPENAPI_INVALID", "Expected a schema object or a boolean.", {
        source: file.source,
        line: rangeIn(file, pointer).start,
      })
    if (typeof schema.$ref === "string") return schemaName(schema.$ref, pointer, file)
    const wrap = (type: string) => (/[ |&]/.test(type) ? `(${type})` : type)
    const members = (key: string, list: unknown[]) =>
      list.map((member, index) => wrap(typeOf(member, `${pointer}/${key}/${index}`, file)))
    const { allOf, oneOf, anyOf, prefixItems } = schema
    if (isList(allOf) && allOf.length) {
      const types = members("allOf", allOf)
      if (allOf.includes(false)) return "never"
      return types.filter((_, index) => allOf[index] !== true).join(" & ") || "any"
    }
    if (isList(oneOf) && oneOf.length) return members("oneOf", oneOf).join(" | ")
    if (isList(anyOf) && anyOf.length) return members("anyOf", anyOf).join(" | ")
    if (isList(schema.enum) && schema.enum.length)
      return schema.enum.map((value) => JSON.stringify(value)).join(" | ")
    if ("const" in schema) return JSON.stringify(schema.const)
    const format = (name: string) => {
      if (name === "array") {
        if (!openApi30 && isList(prefixItems) && prefixItems.length) {
          // `<` read the bound as a number; `Number` keeps that reading for one that is not.
          const minItems = Number(schema.minItems ?? 0)
          const positions = prefixItems.map(
            (item, index) =>
              wrap(typeOf(item, `${pointer}/prefixItems/${index}`, file)) +
              (index < minItems ? "" : "?"),
          )
          if (schema.items !== false)
            positions.push(`...${wrap(typeOf(schema.items, `${pointer}/items`, file))}[]`)
          return `[${positions.join(", ")}]`
        }
        return `${wrap(typeOf(schema.items, `${pointer}/items`, file))}[]`
      }
      const values = schema.additionalProperties
      if (
        name !== "object" ||
        values === undefined ||
        Object.keys(schema.properties ?? {}).length ||
        Object.keys(schema.patternProperties ?? {}).length
      )
        return name
      const at = pointer + "/additionalProperties"
      if (!schemaValue(values))
        throw new DocsError(
          "DOCS_OPENAPI_INVALID",
          "additionalProperties must be a schema or a boolean.",
          { source: file.source, line: rangeIn(file, at).start },
        )
      // OpenAPI 3.0 allows boolean additionalProperties even though it disallows standalone boolean schemas.
      const valueType =
        values === false
          ? "never"
          : values === true || (mapping(values) && !Object.keys(values).length)
            ? "any"
            : typeOf(values, at, file)
      return `Record<string, ${valueType}>`
    }
    // A name that is not text matches no type keyword, so it is listed as given.
    if (isList(schema.type))
      return schema.type.map((name) => (typeof name === "string" ? format(name) : name)).join(" | ")
    if (typeof schema.type !== "string") return format("object")
    const type = format(schema.type)
    return openApi30 && schema.nullable === true && type !== "null" ? `${type} | null` : type
  }

  /**
   * A schema's fields: those inherited through references and `allOf` members, then its own, each
   * followed by the fields of an inline object it holds. A later declaration of the same name replaces an earlier one in
   * place; a field is required if any level requires it, and a nested field if its own object requires it.
   */
  function fieldsOf(schema: Json, pointer: string, file: Loaded): Field[] {
    const fields = new Map<string, Field>()
    const required = new Map<string, RequiredSource[]>()
    function collect(
      schema: unknown,
      pointer: string,
      file: Loaded,
      prefix: string,
      depth: number,
    ) {
      if (typeof schema === "boolean") {
        typeOf(schema, pointer, file)
        return
      }
      if (depth > 16)
        throw new DocsError(
          "DOCS_OPENAPI_REF",
          "Schema field inheritance nests or refers to itself too deeply.",
          { source: file.source, line: rangeIn(file, pointer).start },
        )
      // Only a mapping declares fields.
      if (!mapping(schema)) return
      if (typeof schema.$ref === "string") {
        typeOf(schema, pointer, file)
        const { target, fragment } = follow(schema.$ref, file, pointer)
        collect(valueAt(target, fragment), fragment, target, prefix, depth + 1)
        if (openApi30) return
      }
      const allOf = schema.allOf ?? []
      for (const [index, member] of (isList(allOf) ? allOf : []).entries()) {
        const at = `${pointer}/allOf/${index}`
        // A referenced member advances the depth when it follows its target.
        const referenced = mapping(member) && typeof member.$ref === "string"
        collect(member, at, file, prefix, referenced ? depth : depth + 1)
      }
      for (const [name, property] of entries(schema.properties)) {
        const at = `${pointer}/properties/${escapeKey(name)}`
        const fieldName = prefix + name
        const references = referencesOf(property, at, file)
        const type = typeOf(property, at, file)
        const declared = mappingOf(property)
        fields.set(fieldName, {
          name: fieldName,
          type,
          ...(references.length && { schemaReferences: references }),
          required: false,
          description: text(declared.description),
          ...deprecated(property),
          source: file.source,
          revision: file.revision,
          range: rangeIn(file, at),
        })
        // An inline object has no schema page of its own, so its fields follow the parent as `name.inner`, or
        // `name[].inner` for an array of inline objects. Referenced schemas keep their own entity and table instead.
        const inline = (value: unknown) =>
          mapping(value) &&
          typeof value.$ref !== "string" &&
          (!!value.properties || !!value.allOf || !!value.required)
        if (inline(property)) collect(property, at, file, fieldName + ".", depth + 1)
        const array =
          declared.type === "array" || (isList(declared.type) && declared.type.includes("array"))
        if (array && inline(declared.items))
          collect(declared.items, at + "/items", file, fieldName + "[].", depth + 1)
      }
      const names = schema.required === undefined ? [] : schema.required
      if (!isList(names) || !names.every((name): name is string => typeof name === "string"))
        throw new DocsError("DOCS_OPENAPI_INVALID", "Expected required to list property names.", {
          source: file.source,
          line: rangeIn(file, pointer + "/required").start,
        })
      for (const [index, name] of names.entries()) {
        const key = prefix + name,
          at = pointer + "/required/" + index
        const sources = required.get(key) ?? []
        if (!sources.some((item) => item.source === file.source && item.pointer === at))
          sources.push({
            source: file.source,
            revision: file.revision,
            pointer: at,
            range: rangeIn(file, at),
          })
        required.set(key, sources)
      }
    }
    collect(schema, pointer, file, "", 0)
    return [...fields.values()].map((field) => {
      const requiredSources = required.get(field.name)
      return requiredSources ? { ...field, required: true, requiredSources } : field
    })
  }

  function examplesOf(media: Json, pointer: string, file: Loaded): Examples {
    const examples: Example[] =
      "example" in media ? [{ name: "example", value: media.example }] : []
    const externalExamples: ExternalExample[] = []
    for (const [name, value] of entries(media.examples)) {
      const resolved = component(value, `${pointer}/examples/${escapeKey(name)}`, file, "examples")
      const example = mappingOf(resolved.value)
      const declaration = resolved.file
      const label = {
        name,
        ...(typeof example.summary === "string" && { summary: example.summary }),
      }
      if ("value" in example) examples.push({ ...label, value: example.value })
      else if (typeof example.externalValue === "string")
        externalExamples.push({
          ...label,
          externalValue: example.externalValue,
          source: declaration.source,
        })
    }
    return {
      ...(examples.length && { examples }),
      ...(externalExamples.length && { externalExamples }),
    }
  }

  function mediaTypes(owner: Located<Json>) {
    return entries(owner.value.content).map(([contentType, declared]): MediaType => {
      const media = mappingOf(declared)
      const pointer = owner.pointer + "/content/" + escapeKey(contentType)
      const references = referencesOf(media.schema, pointer + "/schema", owner.file)
      const schema = typeOf(media.schema, pointer + "/schema", owner.file)
      // A direct named type (including arrays) already identifies its sole target in the original wire format.
      const direct =
        references.length === 1 &&
        references[0] === elementType(schema) &&
        isDirectSchema(media.schema)
      return {
        contentType,
        schema,
        ...(!direct && { schemaReferences: references }),
        ...examplesOf(media, pointer, owner.file),
      }
    })
  }

  function namedValue(
    located: Located<Json>,
    name: string,
    kind: "parameter" | "header",
  ): NamedValue {
    const { value, pointer, file } = located
    const base = {
      name,
      required: value.required === true,
      description: text(value.description),
      ...deprecated(value),
    }
    if (!("content" in value)) {
      const references = referencesOf(value.schema, pointer + "/schema", file)
      const type = typeOf(value.schema, pointer + "/schema", file)
      return {
        ...base,
        type,
        ...(references.length && { schemaReferences: references }),
        ...examplesOf(value, pointer, file),
      }
    }
    const content = value.content
    if (
      "schema" in value ||
      !content ||
      typeof content !== "object" ||
      Array.isArray(content) ||
      Object.keys(content).length !== 1 ||
      !Object.values(content).every(
        (entry) => entry && typeof entry === "object" && !Array.isArray(entry),
      )
    )
      throw new DocsError(
        "DOCS_OPENAPI_INVALID",
        `A content ${kind} must declare one media type and omit schema.`,
        { source: file.source, line: rangeIn(file, pointer + "/content").start },
      )
    const media = mediaTypes(located)[0]!
    const references = mediaReferences(media)
    const { schema, schemaReferences: _, ...representation } = media
    return {
      ...base,
      type: schema,
      ...(references.length && { schemaReferences: references }),
      ...representation,
    }
  }

  function responseHeaders(response: Located<Json>): ResponseHeader[] {
    const { value, pointer, file } = response
    if (value.headers === undefined) return []
    const at = pointer + "/headers"
    if (!mapping(value.headers))
      throw new DocsError("DOCS_OPENAPI_INVALID", "Expected a response header map.", {
        source: file.source,
        line: rangeIn(file, at).start,
      })
    const headers: ResponseHeader[] = []
    for (const [name, entry] of Object.entries(value.headers)) {
      if (name.toLowerCase() === "content-type") continue
      const header = component(entry, at + "/" + escapeKey(name), file, "headers")
      const { value: declared } = header
      if (!mapping(declared))
        throw new DocsError("DOCS_OPENAPI_INVALID", "Expected a Header Object.", {
          source: header.file.source,
          line: rangeIn(header.file, header.pointer).start,
        })
      headers.push(namedValue({ ...header, value: declared }, name, "header"))
    }
    return headers
  }

  /** Security requirements, with each scheme looked up in `components.securitySchemes` (references followed). */
  function securityOf(requirements: unknown, pointer: string, file = root): SecurityScheme[][] {
    if (!isList(requirements))
      throw new DocsError(
        "DOCS_OPENAPI_INVALID",
        "Expected security to be a list of requirements.",
        { source: file.source, line: rangeIn(file, pointer).start },
      )
    return requirements.map((requirement, index) =>
      entries(requirement).map(([name, scopes]) => {
        const declared = member(member(spec.components, "securitySchemes"), name)
        if (!declared)
          throw new DocsError("DOCS_OPENAPI_REF", `Unknown security scheme ${name}.`, {
            source: file.source,
            line: rangeIn(file, `${pointer}/${index}`).start,
          })
        const resolved = component(
          declared,
          `/components/securitySchemes/${escapeKey(name)}`,
          root,
          "securitySchemes",
        )
        const scheme = mappingOf(resolved.value)
        const type = String(scheme.type ?? "unknown")
        if (type === "apiKey" && typeof scheme.name !== "string")
          throw new DocsError("DOCS_OPENAPI_INVALID", "An API key security scheme needs a name.", {
            source: resolved.file.source,
            line: rangeIn(resolved.file, resolved.pointer).start,
          })
        const label =
          type === "http"
            ? `HTTP ${String(scheme.scheme ?? "")}`.trim()
            : type === "apiKey"
              ? `API key in ${String(scheme.in)} ${inlineCode(text(scheme.name))}`
              : type === "oauth2"
                ? "OAuth 2"
                : type === "openIdConnect"
                  ? "OpenID Connect"
                  : type === "mutualTLS"
                    ? "Mutual TLS"
                    : type
        return {
          name,
          type,
          label,
          scopes: isList(scopes) ? scopes.map(String) : [],
          ...(type === "apiKey" &&
            typeof scheme.in === "string" &&
            typeof scheme.name === "string" && { in: scheme.in, parameter: scheme.name }),
        }
      }),
    )
  }

  function pathItem(
    value: unknown,
    file: Loaded,
    pointer: string,
    seen = new Set<string>(),
  ): {
    fields: Map<string, Located>
    mounts: ApiOperation["components"]
  } {
    const location = { source: file.source, line: rangeIn(file, pointer).start }
    if (!mapping(value))
      throw new DocsError("DOCS_OPENAPI_INVALID", "Expected a Path Item object.", location)
    const key = JSON.stringify([file.source, pointer])
    if (seen.has(key) || seen.size === 32)
      throw new DocsError(
        "DOCS_OPENAPI_REF",
        "Circular or excessively nested Path Item reference.",
        location,
      )
    seen.add(key)
    const fields = new Map<string, Located>()
    const mounts: ApiOperation["components"] = []
    if ("$ref" in value) {
      if (typeof value.$ref !== "string" || !value.$ref)
        throw new DocsError("DOCS_OPENAPI_REF", "Expected a Path Item reference.", location)
      const {
        target,
        fragment,
        location: referenceLocation,
      } = follow(value.$ref, file, pointer + "/$ref")
      if ((fragment && !fragment.startsWith("/")) || !target.lines.has(fragment))
        throw new DocsError(
          "DOCS_OPENAPI_REF",
          `Unknown Path Item ${value.$ref}.`,
          referenceLocation,
        )
      const inherited = pathItem(valueAt(target, fragment), target, fragment, seen)
      for (const [name, field] of inherited.fields) fields.set(name, field)
      mounts.push(...inherited.mounts)
    }
    if (seen.size > 1 || "$ref" in value) {
      mounts.unshift({
        source: file.source,
        revision: file.revision,
        pointer,
        range: rangeIn(file, pointer),
      })
    }
    for (const [name, field] of Object.entries(value)) {
      if (name === "$ref") continue
      const at = pointer + "/" + escapeKey(name)
      if (fields.has(name))
        throw new DocsError(
          "DOCS_OPENAPI_REF",
          `Conflicting Path Item field ${name} beside $ref.`,
          { source: file.source, line: rangeIn(file, at).start },
        )
      fields.set(name, { value: field, file, pointer: at })
    }
    return { fields, mounts }
  }

  /** The first server of a `servers` list, with each `{variable}` at its default. */
  function serverOf(servers: unknown, pointer: string, file: Loaded): string | undefined {
    if (servers === undefined) return undefined
    const first = isList(servers) ? servers[0] : undefined
    if (first === undefined) return undefined
    if (!mapping(first) || typeof first.url !== "string")
      throw new DocsError(
        "DOCS_OPENAPI_INVALID",
        "Expected servers to list Server objects with a url.",
        { source: file.source, line: rangeIn(file, pointer).start },
      )
    return first.url.replace(/\{([^}]+)\}/g, (match: string, name: string) => {
      const value = member(member(first.variables, name), "default")
      return typeof value === "string" ? value : match
    })
  }
  /** `x-codeSamples` (or the older `x-code-samples`): each needs a language and its source. */
  function declaredSamples(
    operation: Json,
    pointer: string,
    file: Loaded,
  ): DeclaredCodeSample[] | undefined {
    const key =
      "x-codeSamples" in operation
        ? "x-codeSamples"
        : "x-code-samples" in operation
          ? "x-code-samples"
          : undefined
    if (!key) return undefined
    const samples = operation[key]
    const at = `${pointer}/${key}`
    const declared = isList(samples) ? samples.flatMap((sample) => codeSample(sample) ?? []) : []
    if (!isList(samples) || declared.length !== samples.length)
      throw new DocsError(
        "DOCS_OPENAPI_INVALID",
        `Expected ${key} to list objects with a lang and source.`,
        { source: file.source, line: rangeIn(file, at).start },
      )
    return declared
  }
  const documentServer = serverOf(spec.servers, "/servers", root)

  const operations: ApiOperation[] = []
  for (const [path, item] of entries(spec.paths)) {
    if (path.startsWith("x-")) continue
    const { fields, mounts } = pathItem(item, root, `/paths/${escapeKey(path)}`)
    for (const method of methods) {
      const entry = fields.get(method)
      if (!entry) continue
      const { value: operation, file, pointer } = entry
      if (
        !mapping(operation) ||
        typeof operation.operationId !== "string" ||
        !operation.operationId
      )
        throw new DocsError(
          "DOCS_OPENAPI_INVALID",
          `${method.toUpperCase()} ${path} needs an operationId for a stable identity.`,
          { source: file.source, line: rangeIn(file, pointer).start },
        )
      reached = [...mounts]
      const parameters = new Map<
        string,
        { located: Located<Json>; name: string; location: string }
      >()
      const localParams =
        operation.parameters === undefined
          ? undefined
          : { value: operation.parameters, file, pointer: pointer + "/parameters" }
      for (const params of [fields.get("parameters"), localParams]) {
        if (!params) continue
        if (!isList(params.value))
          throw new DocsError("DOCS_OPENAPI_INVALID", "Expected a parameter list.", {
            source: params.file.source,
            line: rangeIn(params.file, params.pointer).start,
          })
        const declared = new Set<string>()
        for (const [index, value] of params.value.entries()) {
          const at = `${params.pointer}/${index}`
          const located = fieldsAt(component(value, at, params.file, "parameters"))
          const { name, in: location } = located.value
          const evidence = {
            source: located.file.source,
            line: rangeIn(located.file, located.pointer).start,
          }
          if (typeof name !== "string" || !name || typeof location !== "string" || !location)
            throw new DocsError(
              "DOCS_OPENAPI_INVALID",
              "A parameter needs a name and location.",
              evidence,
            )
          const key = JSON.stringify([name, location])
          if (declared.has(key))
            throw new DocsError(
              "DOCS_OPENAPI_INVALID",
              `Duplicate ${location} parameter ${name}.`,
              evidence,
            )
          declared.add(key)
          parameters.set(key, { located, name, location })
        }
      }
      const pathServers = fields.get("servers")
      const server =
        serverOf(operation.servers, `${pointer}/servers`, file) ??
        (pathServers
          ? serverOf(pathServers.value, pathServers.pointer, pathServers.file)
          : undefined) ??
        documentServer
      const samples = declaredSamples(operation, pointer, file)
      const body = operation.requestBody
        ? fieldsAt(
            component(operation.requestBody, `${pointer}/requestBody`, file, "requestBodies"),
          )
        : undefined
      const [first, ...alternatives] = body ? mediaTypes(body) : []
      operations.push({
        operationId: operation.operationId,
        method: method.toUpperCase(),
        path,
        summary: text(operation.summary),
        description: text(operation.description),
        ...deprecated(operation),
        ...(isList(operation.tags) && operation.tags.length
          ? { tags: operation.tags.map(String) }
          : {}),
        ...("security" in operation
          ? { security: securityOf(operation.security, `${pointer}/security`, file) }
          : "security" in spec
            ? { security: securityOf(spec.security, "/security") }
            : {}),
        parameters: [...parameters.values()].map(({ located, name, location }) => ({
          ...namedValue(located, name, "parameter"),
          in: location,
        })),
        ...(body && first
          ? {
              requestBody: {
                required: body.value.required === true,
                ...first,
                ...(alternatives.length && { alternatives }),
              },
            }
          : {}),
        responses: entries(operation.responses).map(([status, value]) => {
          const response = fieldsAt(
            component(value, `${pointer}/responses/${escapeKey(status)}`, file, "responses"),
          )
          const [primary, ...alternatives] = mediaTypes(response)
          const headers = responseHeaders(response)
          return {
            status,
            description: text(response.value.description),
            ...primary,
            ...(alternatives.length && { alternatives }),
            ...(headers.length && { headers }),
          }
        }),
        range: rangeIn(file, pointer),
        ...(file !== root && { declaration: { source: file.source, revision: file.revision } }),
        components: reached,
        ...(server !== undefined && { server }),
        ...(samples && { codeSamples: samples }),
      })
    }
  }
  // Fields can reach schemas in further files, which join the end of `order` and are read in turn.
  const schemas: Schema[] = []
  for (let index = 0; index < order.length; index++) {
    const name = order[index]!
    const { file, pointer } = named.get(name)!
    const schema = valueAt(file, pointer)
    if (!schemaValue(schema))
      throw new DocsError("DOCS_OPENAPI_INVALID", `Invalid schema ${name}.`, {
        source: file.source,
        line: rangeIn(file, pointer).start,
      })
    const allOf = mapping(schema) && isList(schema.allOf) ? schema.allOf : []
    const objectComposition = allOf.length > 0 && allOf.every((member) => mapping(member))
    const type = objectComposition ? "object" : typeOf(schema, pointer, file)
    const references = referencesOf(schema, pointer, file, false)
    schemas.push({
      name,
      ...(references.length && { schemaReferences: references }),
      source: file.source,
      revision: file.revision,
      type,
      range: rangeIn(file, pointer),
      fields: mapping(schema) ? fieldsOf(schema, pointer, file) : [],
    })
  }
  for (const schema of schemas) {
    const sites = aliases.get(schema.name)
    if (sites) schema.aliases = sites
  }
  return {
    source,
    revision: root.revision,
    ...(gitSources.size && { gitSources: Object.fromEntries(gitSources) }),
    title: text(member(spec.info, "title"), source),
    version: text(member(spec.info, "version")),
    operations,
    schemas,
  }
}

const elementType = (type: string) => type.replace(/(\[\])+$/, "")
function isDirectSchema(schema: unknown): boolean {
  return (
    mapping(schema) &&
    (typeof schema.$ref === "string" || (schema.type === "array" && isDirectSchema(schema.items)))
  )
}

/** A declared code sample, or undefined unless it has a language, a source and, optionally, a text label. */
function codeSample(sample: unknown): DeclaredCodeSample | undefined {
  if (
    !mapping(sample) ||
    typeof sample.lang !== "string" ||
    !sample.lang ||
    typeof sample.source !== "string" ||
    (sample.label !== undefined && typeof sample.label !== "string")
  )
    return undefined
  return {
    lang: sample.lang,
    ...(sample.label && { label: sample.label }),
    source: sample.source,
  }
}

function mediaReferences(media: { schema?: string; schemaReferences?: string[] }) {
  return media.schemaReferences ?? (media.schema ? [elementType(media.schema)] : [])
}

export const schemasOf = (operation: ApiOperation) => [
  ...new Set([
    ...(operation.requestBody
      ? [operation.requestBody, ...(operation.requestBody.alternatives ?? [])].flatMap(
          mediaReferences,
        )
      : []),
    ...operation.responses.flatMap((response) =>
      [response, ...(response.alternatives ?? [])].flatMap(mediaReferences),
    ),
    ...operation.responses.flatMap((response) =>
      (response.headers ?? []).flatMap((header) => header.schemaReferences ?? []),
    ),
    ...operation.parameters.flatMap((parameter) => parameter.schemaReferences ?? []),
  ]),
]

type EntityScope = { scope: string; context?: Context }

/** Build one operation's facts and reachable models for a reference page. */
export function apiEntities(spec: ApiSpec, operation: ApiOperation, options: EntityScope) {
  const { entities, schemas } = collectEntities(spec, options, operation)
  return { id: entities[0]!.id, schemas, entities }
}

/** All operations, schemas and fields in an extracted specification, including models with no operation consumers. */
export function openApiEntities(spec: ApiSpec, options: EntityScope): EntityInput[] {
  return collectEntities(spec, options).entities
}

function collectEntities(spec: ApiSpec, options: EntityScope, selected?: ApiOperation) {
  const context = options.context ?? {}
  const at = (
    range: LineRange,
    symbol: string,
    file: { source: string; revision: string } = spec,
  ): Provenance => ({
    source: file.source,
    revision: file.revision,
    symbol,
    range,
    extractor,
    evidence: "extracted",
    ...(spec.gitSources &&
      Object.hasOwn(spec.gitSources, file.source) && { git: spec.gitSources[file.source] }),
  })
  const schemaId = (name: string) => `schema:${options.scope}/${name}`
  const known = new Map(spec.schemas.map((schema) => [schema.name, schema]))
  const entities: EntityInput[] = []
  const roots = selected ? schemasOf(selected).filter((name) => known.has(name)) : [...known.keys()]
  for (const operation of selected ? [selected] : spec.operations) {
    const used = selected ? roots : schemasOf(operation).filter((name) => known.has(name))
    const body = operation.requestBody
    const requiredSchema =
      body && !body.alternatives?.length && !body.schemaReferences
        ? elementType(body.schema)
        : undefined
    const { range, declaration, components, ...data } = operation
    entities.push({
      id: `api:${options.scope}/${operation.operationId}`,
      type: "api",
      context,
      data,
      provenance: [
        at(range, `${operation.method} ${operation.path}`, declaration),
        ...components.map((item) => at(item.range, `#${item.pointer}`, item)),
      ],
      relations: used.map((name) => ({
        type: name === requiredSchema ? "requires" : "references",
        target: schemaId(name),
        evidence: "extracted",
      })),
    })
  }
  const reachable = new Set(roots)
  function modelEdges(names: readonly string[] = []) {
    return names.map((name) => {
      reachable.add(name)
      return { type: "references" as const, target: schemaId(name), evidence: "extracted" as const }
    })
  }
  // A model may refer back to one already visited. Keep operation edges direct and emit each reachable model once.
  for (const name of reachable) {
    const schema = known.get(name)!
    entities.push({
      id: schemaId(name),
      type: "schema",
      context,
      provenance: [
        at(schema.range, name, schema),
        ...(schema.aliases ?? []).map((site) => at(site.range, "#" + site.pointer, site)),
      ],
      data: {
        name,
        type: schema.type,
        required: schema.fields.filter((field) => field.required).map((field) => field.name),
      },
      relations: [
        ...modelEdges(schema.schemaReferences),
        ...schema.fields.map((field, order) => ({
          type: "contains" as const,
          target: `field:${options.scope}/${name}#${field.name}`,
          evidence: "extracted" as const,
          order,
        })),
      ],
    })
    for (const {
      range: fieldRange,
      source,
      revision,
      requiredSources = [],
      schemaReferences,
      ...field
    } of schema.fields)
      entities.push({
        id: `field:${options.scope}/${name}#${field.name}`,
        type: "field",
        context,
        data: field,
        ...(schemaReferences?.length && { relations: modelEdges(schemaReferences) }),
        provenance: [
          at(fieldRange, `${name}.${field.name}`, { source, revision }),
          ...requiredSources.map((item) => at(item.range, "#" + item.pointer, item)),
        ],
      })
  }
  return { schemas: roots.map(schemaId), entities }
}

const cell = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ")
const table = (head: string[], rows: string[][]) =>
  [
    `| ${head.join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map(cell).join(" | ")} |`),
  ].join("\n")
type TableOutline = { kind: string; text: string; anchor: string; reference: string; level: number }
const anchorSegment = (value: string) =>
  value.replace(
    /[^\p{L}\p{N}-]/gu,
    (character) => "_" + character.codePointAt(0)!.toString(16) + "_",
  )

function outlinedTable(
  head: string[],
  rows: string[][],
  outlines: readonly (TableOutline | null)[],
) {
  const [parsed] = parseContentMarkdown(table(head, rows)).content.blocks
  if (parsed?.type !== "table") return { type: "markdown" as const, value: table(head, rows) }
  return { ...parsed, rowOutlines: [null, ...outlines] }
}
const kebab = (text: string) =>
  text
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()

const mediaSchemas = (spec: ApiSpec, media: { schema?: string; schemaReferences?: string[] }) =>
  mediaReferences(media).flatMap(
    (name) => spec.schemas.find((schema) => schema.name === name) ?? [],
  )
/**
 * The text API pages write inside sections, per locale. Section titles are not here: a collection's template config
 * names them (`sections.parameters.title`), like any template's.
 */
export const englishApiText = {
  name: "Name",
  in: "In",
  type: "Type",
  required: "Required",
  description: "Description",
  field: "Field",
  status: "Status",
  body: "Body",
  yes: "Yes",
  no: "No",
  requiredBody: "required",
  optionalBody: "optional",
  example: "Example",
  deprecated: "Deprecated.",
  authentication: "Authentication:",
  none: "none",
  and: "and",
  or: "or",
  scopes: "scopes",
  tryIt: "Try it",
  tryItNote:
    "Requests go from your browser to {server}. The browser blocks the response unless the server allows this site with CORS.",
  tryItCredentials: "Credentials stay in this page and are never stored.",
  pathParameters: "Path parameters",
  queryParameters: "Query parameters",
  headerParameters: "Headers",
  credentials: "Credentials",
  token: "Bearer token",
  username: "Username",
  password: "Password",
  showSecret: "Show",
  bodyLabel: "Body",
  send: "Send request",
  sending: "Sending…",
  response: "Response",
  responseHeaders: "Response headers",
  responseBody: "Response body",
  requestFailed:
    "The request failed. The server may be unreachable, or its CORS policy does not allow this site.",
  invalidJson: "The body is not valid JSON.",
  emptyBody: "No body.",
}
export type ApiText = typeof englishApiText
const builtInApiText: Record<string, ApiText> = {
  en: englishApiText,
  fr: {
    name: "Nom",
    in: "Emplacement",
    type: "Type",
    required: "Requis",
    description: "Description",
    field: "Champ",
    status: "Statut",
    body: "Corps",
    yes: "Oui",
    no: "Non",
    requiredBody: "requis",
    optionalBody: "facultatif",
    example: "Exemple",
    deprecated: "Obsolète.",
    authentication: "Authentification :",
    none: "aucune",
    and: "et",
    or: "ou",
    scopes: "portées",
    tryIt: "Essayer",
    tryItNote:
      "Les requêtes partent de votre navigateur vers {server}. Le navigateur bloque la réponse si le serveur n’autorise pas ce site par CORS.",
    tryItCredentials: "Les identifiants restent dans cette page et ne sont jamais enregistrés.",
    pathParameters: "Paramètres de chemin",
    queryParameters: "Paramètres de requête",
    headerParameters: "En-têtes",
    credentials: "Identifiants",
    token: "Jeton Bearer",
    username: "Nom d’utilisateur",
    password: "Mot de passe",
    showSecret: "Afficher",
    bodyLabel: "Corps",
    send: "Envoyer la requête",
    sending: "Envoi…",
    response: "Réponse",
    responseHeaders: "En-têtes de réponse",
    responseBody: "Corps de réponse",
    requestFailed:
      "La requête a échoué. Le serveur est peut-être injoignable, ou sa politique CORS n’autorise pas ce site.",
    invalidJson: "Le corps n’est pas du JSON valide.",
    emptyBody: "Aucun corps.",
  },
}
/** The text for a locale: project overrides, then built-in text for the locale or its language, then English. */
export function apiTextFor(
  locale: string | undefined,
  overrides: Record<string, Partial<ApiText>> = {},
): ApiText {
  for (const [key, values] of Object.entries(overrides))
    for (const name of Object.keys(values))
      if (!Object.hasOwn(englishApiText, name))
        throw new DocsError(
          "DOCS_TEMPLATE_INVALID_CONFIG",
          `text.${key}.${name} is not text API pages write.`,
          { field: `text.${key}.${name}` },
        )
  const language = locale?.split("-")[0]
  const base =
    (locale && builtInApiText[locale]) || (language && builtInApiText[language]) || englishApiText
  return { ...base, ...(language ? overrides[language] : {}), ...(locale ? overrides[locale] : {}) }
}

const describe = (item: { description: string; deprecated?: true }, text: ApiText) =>
  item.deprecated
    ? [`**${text.deprecated}**`, item.description].filter(Boolean).join(" ")
    : item.description
const fieldTable = (schema: Schema, text: ApiText) =>
  table(
    [text.field, text.type, text.required, text.description],
    schema.fields.map((field) => [
      inlineCode(field.name),
      inlineCode(field.type),
      field.required ? text.yes : text.no,
      describe(field, text),
    ]),
  )

function modelDetails(schema: Schema, text: ApiText, labelFields: boolean): string[] {
  if (schema.fields.length)
    return [...(labelFields ? [inlineCode(schema.name) + ":"] : []), fieldTable(schema, text)]
  if (schema.type === "object" || schema.type === "unknown") return []
  return [inlineCode(schema.name) + " = " + inlineCode(schema.type)]
}

/** A fenced block longer than any backtick run inside it. JSON values print as JSON; strings print as written. */
function codeBlock(code: string, language: string) {
  const fence = "`".repeat(
    Math.max(3, ...[...code.matchAll(/`+/g)].map((match) => match[0].length + 1)),
  )
  return `${fence}${language}\n${code}\n${fence}`
}
function exampleBlocks({ examples, externalExamples }: Examples, text: ApiText, status?: string) {
  const label = (example: Pick<Example, "name" | "summary">) =>
    `${text.example}${status ? ` ${inlineCode(status)}` : ""}${example.name === "example" ? "" : ` ${inlineCode(example.name)}`}${example.summary ? ` (${example.summary.replace(/\.$/, "")})` : ""}`
  return [
    ...(examples ?? []).flatMap((example) => [
      label(example) + ":",
      typeof example.value === "string"
        ? codeBlock(example.value, "text")
        : codeBlock(JSON.stringify(example.value, null, 2), "json"),
    ]),
    ...(externalExamples ?? []).map(
      (example) => label(example) + " — " + inlineCode(example.externalValue),
    ),
  ]
}

/** "Authentication: `a` (HTTP bearer) and `b` (…), or `c` (…)." An empty alternative means the call may also be anonymous. */
function authentication(security: SecurityScheme[][], text: ApiText) {
  if (!security.length) return `${text.authentication} ${text.none}.`
  const scheme = (item: SecurityScheme) =>
    `${inlineCode(item.name)} (${item.label}${item.scopes.length ? `, ${text.scopes} ${item.scopes.map((scope) => inlineCode(scope)).join(", ")}` : ""})`
  const options = security.map((alternative) =>
    alternative.length ? alternative.map(scheme).join(` ${text.and} `) : text.none,
  )
  return `${text.authentication} ${options.join(`, ${text.or} `)}.`
}

type Page = {
  spec: ApiSpec
  operation: ApiOperation
  scope: string
  api: string
  schemas: string[]
  text: ApiText
  samples?: CodeSampleLanguage[]
  tryIt?: boolean
}

const panelText = (text: ApiText): RequestPanelText => ({
  tryIt: text.tryIt,
  tryItNote: text.tryItNote,
  tryItCredentials: text.tryItCredentials,
  pathParameters: text.pathParameters,
  queryParameters: text.queryParameters,
  headerParameters: text.headerParameters,
  authentication: text.credentials,
  token: text.token,
  username: text.username,
  password: text.password,
  showSecret: text.showSecret,
  bodyLabel: text.bodyLabel,
  send: text.send,
  sending: text.sending,
  response: text.response,
  responseHeaders: text.responseHeaders,
  responseBody: text.responseBody,
  requestFailed: text.requestFailed,
  invalidJson: text.invalidJson,
  emptyBody: text.emptyBody,
})

/** Placeholder values by type, for a request body sample when the spec gives no example. */
const placeholder = (type: string): unknown =>
  type.endsWith("[]")
    ? []
    : type === "string"
      ? "string"
      : type === "integer" || type === "number"
        ? 0
        : type === "boolean"
          ? false
          : null
/** The body a sample sends: the first example, or the required top-level fields of its schema with placeholders. */
function sampleBody(spec: ApiSpec, body: ApiOperation["requestBody"]) {
  if (!body) return undefined
  const example = body.examples?.[0]?.value
  if (example !== undefined) return { contentType: body.contentType, example }
  const [schema] = mediaSchemas(spec, body)
  const fields =
    schema?.fields.filter(
      (field) => field.required && !field.name.includes(".") && !field.name.includes("[]"),
    ) ?? []
  return {
    contentType: body.contentType,
    ...(schema && {
      example: Object.fromEntries(fields.map((field) => [field.name, placeholder(field.type)])),
    }),
  }
}

const template = defineTemplate<Page>({
  id: "api-reference",
  source: "@docs-sdk-dev/openapi",
  revision: version,
  sections: [
    {
      id: "overview",
      required: true,
      build: ({ data }) => {
        // The request panel is web-only: it follows the overview text and adds nothing to Markdown, search or agents.
        const panel =
          data.tryIt === false
            ? undefined
            : requestPanel(
                data.operation,
                sampleBody(data.spec, data.operation.requestBody),
                panelText(data.text),
              )
        return {
          ...markdown(
            [
              data.operation.deprecated ? `**${data.text.deprecated}**` : "",
              data.operation.description || data.operation.summary,
              "```http\n" + `${data.operation.method} ${data.operation.path}` + "\n```",
              data.operation.security ? authentication(data.operation.security, data.text) : "",
            ]
              .filter(Boolean)
              .join("\n\n"),
            data.spec.source,
          ),
          evidence: "extracted",
          derivedFrom: [data.api],
          outline: [
            {
              anchor: "overview",
              kind: "api-endpoint",
              text: data.operation.method + " " + data.operation.path,
              reference: data.api,
            },
          ],
          ...(panel && {
            widget: { name: requestPanelWidget, props: panel, description: "API request panel" },
          }),
        }
      },
    },
    {
      id: "parameters",
      title: "Parameters",
      build: ({ data: { operation, spec, api, scope, text } }) =>
        operation.parameters.length
          ? {
              schemaVersion: 1 as const,
              source: spec.source,
              blocks: [
                outlinedTable(
                  [text.name, text.in, text.type, text.required, text.description],
                  operation.parameters.map((parameter) => [
                    inlineCode(parameter.name),
                    parameter.in,
                    [parameter.type, parameter.contentType]
                      .filter((item): item is string => !!item)
                      .map(inlineCode)
                      .join(" · "),
                    parameter.required ? text.yes : text.no,
                    describe(parameter, text),
                  ]),
                  operation.parameters.map((parameter) => ({
                    kind: "api-parameter",
                    text: parameter.name,
                    anchor: "parameter-" + parameter.in + "-" + anchorSegment(parameter.name),
                    reference: api,
                    level: 3,
                  })),
                ),
                ...operation.parameters
                  .flatMap((parameter) =>
                    exampleBlocks(parameter, text, parameter.in + " " + parameter.name),
                  )
                  .map((value) => ({ type: "markdown" as const, value })),
              ],
              evidence: "extracted",
              derivedFrom: [
                api,
                ...new Set(
                  operation.parameters.flatMap((parameter) =>
                    (parameter.schemaReferences ?? []).map((name) => `schema:${scope}/${name}`),
                  ),
                ),
              ],
            }
          : null,
    },
    {
      id: "request",
      title: "Request body",
      build: ({ data }) => {
        const body = data.operation.requestBody
        if (!body) return null
        const sources = new Set([data.api])
        const lines = [body, ...(body.alternatives ?? [])].flatMap((media) => {
          const schemas = mediaSchemas(data.spec, media)
          for (const schema of schemas) sources.add(`schema:${data.scope}/${schema.name}`)
          return [
            `${inlineCode(media.contentType)}, ${body.required ? data.text.requiredBody : data.text.optionalBody}: ${inlineCode(media.schema)}.`,
            ...schemas.flatMap((schema) =>
              modelDetails(schema, data.text, !!media.schemaReferences),
            ),
            ...exampleBlocks(media, data.text),
          ]
        })
        return {
          ...markdown(lines.join("\n\n"), data.spec.source),
          evidence: "extracted",
          derivedFrom: [...sources],
        }
      },
    },
    {
      id: "samples",
      title: "Code samples",
      build: ({ data }) => {
        const blocks = codeSampleBlocks(
          data.operation,
          data.samples ?? codeSampleLanguages,
          sampleBody(data.spec, data.operation.requestBody),
        )
        if (!blocks.length) return null
        const body = data.operation.requestBody
        const models =
          body && !data.operation.codeSamples?.length && body.examples?.[0] === undefined
            ? mediaSchemas(data.spec, body).slice(0, 1)
            : []
        return {
          ...markdown(blocks.join("\n\n"), data.spec.source),
          evidence: "extracted",
          derivedFrom: [data.api, ...models.map((schema) => `schema:${data.scope}/${schema.name}`)],
        }
      },
    },
    {
      id: "responses",
      title: "Responses",
      required: true,
      build: ({ data }) => {
        // Each response body schema with fields gets one table, in first-use order, so readers see what a response holds.
        const rows = data.operation.responses.flatMap((response) =>
          [response, ...(response.alternatives ?? [])].map((media) => ({
            ...media,
            status: response.status,
            description: response.description,
            multiple: !!response.alternatives?.length,
          })),
        )
        const bodies = [...new Set(rows.flatMap((row) => mediaSchemas(data.spec, row)))]
        const text = data.text
        const headers = data.operation.responses.flatMap((response) =>
          (response.headers ?? []).map((header) => ({ status: response.status, header })),
        )
        const headerRows = headers.map(({ status, header }) => [
          inlineCode(status),
          inlineCode(header.name),
          header.contentType
            ? `${inlineCode(header.type)} · ${inlineCode(header.contentType)}`
            : inlineCode(header.type),
          header.required ? text.yes : text.no,
          describe(header, text),
        ])
        const headerModels = headers.flatMap(({ header }) => mediaSchemas(data.spec, header))
        const models = [...new Set([...bodies, ...headerModels])]
        return {
          schemaVersion: 1 as const,
          source: data.spec.source,
          blocks: [
            outlinedTable(
              [data.text.status, data.text.description, data.text.body],
              rows.map((row) => [
                inlineCode(row.status),
                row.description,
                [row.schema, row.contentType]
                  .filter((value): value is string => !!value)
                  .map(inlineCode)
                  .join(" · "),
              ]),
              rows.map((row, index) =>
                index > 0 && rows[index - 1]?.status === row.status
                  ? null
                  : {
                      anchor: "response-" + anchorSegment(row.status),
                      text: row.status,
                      kind: "api-response",
                      reference: data.api,
                      level: 3,
                    },
              ),
            ),
            ...[
              ...models.flatMap((schema) => modelDetails(schema, text, true)),
              ...rows.flatMap((row) =>
                exampleBlocks(
                  row,
                  text,
                  row.multiple ? row.status + " " + row.contentType : row.status,
                ),
              ),
              ...(headerRows.length
                ? [
                    table(
                      [text.status, text.name, text.type, text.required, text.description],
                      headerRows,
                    ),
                  ]
                : []),
              ...headers.flatMap(({ status, header }) =>
                exampleBlocks(header, text, `${status} ${header.name}`),
              ),
            ].map((value) => ({ type: "markdown" as const, value })),
          ],
          outline: [{ anchor: "responses", kind: "api-responses", reference: data.api }],
          evidence: "extracted",
          derivedFrom: [data.api, ...models.map((schema) => `schema:${data.scope}/${schema.name}`)],
        }
      },
    },
  ],
})

/**
 * One reference page per operation, in document order. Page IDs are the kebab-case operationId; titles are the
 * operation summary. Entries carry the api, schema and field entities, so pages, search and contracts share them.
 */
interface ApiMessages {
  fields: Readonly<Record<string, string>>
  text?: Partial<ApiText>
  sections?: Readonly<Record<string, string>>
}

const messageText = { type: "string" } as const
const messageDictionary = { type: "object", additionalProperties: messageText } as const
const apiMessages = fromJsonSchema<ApiMessages>({
  type: "object",
  additionalProperties: false,
  required: ["fields"],
  properties: {
    fields: messageDictionary,
    text: messageDictionary,
    sections: messageDictionary,
  },
})

function mapApiText(spec: ApiSpec, translate: (key: string, fallback: string) => string): ApiSpec {
  return {
    ...spec,
    title: translate("title", spec.title),
    operations: spec.operations.map((operation) => {
      const prefix = "operations/" + operation.operationId + "/"
      return {
        ...operation,
        summary: translate(prefix + "summary", operation.summary),
        description: translate(prefix + "description", operation.description),
        parameters: operation.parameters.map((parameter) => ({
          ...parameter,
          description: translate(
            prefix + "parameters/" + parameter.in + "/" + parameter.name,
            parameter.description,
          ),
        })),
        responses: operation.responses.map((response) => ({
          ...response,
          description: translate(prefix + "responses/" + response.status, response.description),
        })),
      }
    }),
    schemas: spec.schemas.map((schema) => ({
      ...schema,
      fields: schema.fields.map((field) => ({
        ...field,
        description: translate("schemas/" + schema.name + "/" + field.name, field.description),
      })),
    })),
  }
}

function translateApi(spec: ApiSpec, fields: ApiMessages["fields"], source: string): ApiSpec {
  const used = new Set<string>()
  const result = mapApiText(spec, (key, fallback) => {
    used.add(key)
    return Object.hasOwn(fields, key) ? fields[key]! : fallback
  })
  for (const key of Object.keys(fields))
    if (!used.has(key))
      throw new DocsError("DOCS_DATA_INVALID", "No OpenAPI text field matches " + key + ".", {
        source,
      })
  return result
}

export interface ApiReferenceOptions {
  id: string
  scope: string
  spec: string
  source?: string
  templateConfig?: string
  context?: Context
  /**
   * Only the operations with any of these tags. Declaring one collection per tag, each with its own scope, gives each
   * tag its own navigation group. Every tag listed must match an operation.
   */
  tags?: readonly string[]
  /** With `tags`, also the operations that have no tags, so a group such as "Other" can hold them. */
  untagged?: boolean
  /** The scope of entity IDs (api:, schema:, field:), when collections of one spec share them; defaults to `scope`. */
  entityScope?: string
  /** Replacements for the text API pages write, by locale or language, such as `{ fr: { required: "Obligatoire" } }`. */
  text?: Record<string, Partial<ApiText>>
  /** Optional build inputs that translate the captured schema without changing its structure. */
  messages?: string
  /**
   * The languages of generated request samples, when an operation has an absolute server URL; `false` writes none.
   * Samples a spec declares with `x-codeSamples` are always shown. Defaults to cURL, JavaScript and Python.
   */
  codeSamples?: readonly CodeSampleLanguage[] | false
  /**
   * A web-only "Try it" panel on pages whose operation has an absolute http(s) server: readers fill in parameters,
   * credentials and the body, and send the request from their browser. `false` turns it off. Defaults to on.
   */
  tryIt?: boolean
}

export function apiReference(options: ApiReferenceOptions) {
  const from = apiRecords(options)
  return defineCollection<Page, typeof from>({
    id: options.id,
    scope: options.scope,
    template,
    templateConfig: options.templateConfig,
    source: options.source ?? options.spec,
    from,
  })
}

function apiRecords(options: ApiReferenceOptions) {
  const samples =
    options.codeSamples === false ? [] : [...(options.codeSamples ?? codeSampleLanguages)]
  for (const language of samples)
    if (!codeSampleLanguages.includes(language))
      throw new DocsError(
        "DOCS_OPENAPI_INVALID",
        `codeSamples lists ${String(language)}; use ${codeSampleLanguages.join(", ")} or false.`,
        { source: options.spec, field: "codeSamples" },
      )
  // Pages are written in the language of the collection's context; check overrides when the project loads.
  const text = apiTextFor(options.context?.locale, options.text)
  return defineSource<Page>({
    sourceId: "api",
    cache: { version: "2", inputs: "context", options },
    async load(host) {
      const original = await extractOpenApi(host.read, options.spec)
      const fields = new Map<string, string>()
      if (options.messages)
        mapApiText(original, (key, value) => {
          fields.set(key, value)
          return value
        })
      const defaults = {
        fields: Object.fromEntries(fields),
        text,
        sections: Object.fromEntries(
          template.sections.map(({ id, title }) => [id, typeof title === "string" ? title : id]),
        ),
      }
      const base = options.context ?? {}
      const variants = options.messages
        ? (await readDimensionData(host, options.messages, apiMessages, defaults, [base])).filter(
            ({ context }) => !Object.keys(base).length || Object.keys(context).length,
          )
        : []
      const baseTranslated = variants.some(
        ({ context }) => canonicalJson(context) === canonicalJson(base),
      )
      const editions = [
        ...(baseTranslated
          ? []
          : [
              {
                spec: original,
                context: options.context,
                text,
                provenance: undefined,
                sections: undefined,
                review: undefined,
              },
            ]),
        ...variants.map(({ context, data, source, provenance, paths, review }) => {
          const changes = (name: string, map: Record<string, string> = {}) =>
            Object.entries(map).filter(
              ([key]) =>
                !paths ||
                paths.some(
                  ([field, item]) => field === name && (item === key || item === undefined),
                ),
            )
          return {
            spec: translateApi(original, data.fields, source),
            context,
            text: {
              ...apiTextFor(context.locale),
              ...Object.fromEntries(changes("text", data.text)),
            },
            provenance,
            sections: Object.fromEntries(
              changes("sections", data.sections).map(([id, title]) => [id, { title }]),
            ),
            review,
          }
        }),
      ]
      for (const variant of variants)
        if (variant.data.text) apiTextFor("messages", { messages: variant.data.text })
      return {
        records: editions.flatMap(({ spec, context, text, provenance, sections, review }) => {
          const wanted = options.tags && new Set(options.tags)
          for (const tag of wanted ?? [])
            if (!spec.operations.some((operation) => operation.tags?.includes(tag)))
              throw new DocsError(
                "DOCS_OPENAPI_INVALID",
                `No operation in ${options.spec} has the tag ${tag}.`,
                { source: options.spec, field: "tags" },
              )
          const operations = wanted
            ? spec.operations.filter(
                (operation) =>
                  operation.tags?.some((tag) => wanted.has(tag)) ||
                  (options.untagged && !operation.tags),
              )
            : spec.operations
          return operations.map((operation) => {
            const extracted = apiEntities(spec, operation, {
              scope: options.entityScope ?? options.scope,
              context,
            })
            const schemaPrefix = "schema:" + (options.entityScope ?? options.scope) + "/"
            const shown = new Set([
              "operations/" + operation.operationId + "/",
              ...extracted.entities.flatMap(({ id, type }) =>
                type === "schema" ? ["schemas/" + id.slice(schemaPrefix.length) + "/"] : [],
              ),
            ])
            // Built-in page text for the locale needs no overlay review, and an untitled section shows no title.
            const builtIn = apiTextFor(context?.locale)
            const reads = ([field, key]: readonly string[]) =>
              field === "fields"
                ? [...shown].some((prefix) => key!.startsWith(prefix))
                : field === "sections"
                  ? typeof template.sections.find(({ id }) => id === key)?.title === "string"
                  : builtIn[key as keyof ApiText] === englishApiText[key as keyof ApiText]
            return {
              id: kebab(operation.operationId),
              title: operation.summary || operation.operationId,
              source: options.spec,
              ...(context && Object.keys(context).length ? { dimensions: context } : {}),
              ...(provenance && { provenance }),
              ...(sections && { sections }),
              ...(review && {
                derivationOverlay: { source: review.source, pending: review.pending.filter(reads) },
              }),
              data: {
                spec,
                operation,
                scope: options.entityScope ?? options.scope,
                api: extracted.id,
                schemas: extracted.schemas,
                text,
                samples,
                tryIt: options.tryIt !== false,
              },
              entities: extracted.entities,
            }
          })
        }),
      }
    },
  })
}

/** Discover API entries from a captured specification for any compatible template. */
export function openapi(
  spec: string,
  options: Omit<ApiReferenceOptions, "id" | "scope" | "spec" | "source" | "templateConfig"> = {},
) {
  return defineSource<Page>({
    sourceId: "api",
    cache: { version: "1", inputs: "context", options: { spec, options } },
    load: (context) =>
      apiRecords({ ...options, id: context.scope, scope: context.scope, spec }).load(context),
  })
}

/** Default OpenAPI sections, usable with a custom source or extendTemplate. */
export function apiTemplate() {
  return template
}

/** Install the OpenAPI source and recommended page template as one selectable Extension. */
export function apiReferencePreset(
  spec: string,
  options: Parameters<typeof openapi>[1] & { scope?: string } = {},
) {
  const { scope = "api", ...settings } = options
  return defineExtension({
    id: "presets/api-reference/" + scope,
    version: "1",
    collections: [
      { id: scope, scope, source: spec, from: openapi(spec, settings), template: apiTemplate() },
    ],
  })
}
