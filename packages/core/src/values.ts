import { canonicalJson, DocsError } from "@docs-sdk-dev/reader"
import { isJsonValue, isValueReference, type JsonValue } from "@docs-sdk-dev/reader/content-schema"
import type { Provenance } from "./model.js"

import type { ValueReference } from "@docs-sdk-dev/reader/content-schema"
export type { ValueReference } from "@docs-sdk-dev/reader/content-schema"
type Kind = ValueReference["kind"]
export interface ValueObservation {
  ref: ValueReference
  value: JsonValue
  variant?: string
}
export interface ValueResult {
  value: JsonValue
  variant?: string
  reads?: readonly ValueObservation[]
  provenance?: readonly Provenance[]
  entities?: readonly string[]
}
export type ValueProvider = (
  reference: ValueReference,
  read: (reference: ValueReference) => JsonValue,
) => ValueResult
export interface ValueEnvironment {
  named?: Readonly<Record<string, JsonValue>>
  namedOrigins?: Readonly<Record<string, Provenance>>
  data?: JsonValue
  context?: Readonly<Record<string, JsonValue>>
  state?: Readonly<Record<string, JsonValue>>
  params?: Readonly<Record<string, JsonValue>>
  props?: Readonly<Record<string, JsonValue>>
  resources?: Readonly<Record<string, JsonValue>>
  /** Legacy entries for existing `provider` references. Prefer `computed` for new computations. */
  providers?: Readonly<Record<string, ValueProvider>>
  computed?: Readonly<Record<string, ValueProvider>>
}
type ComputeArgument =
  | JsonValue
  | ValueReference
  | readonly ComputeArgument[]
  | { readonly [key: string]: ComputeArgument }
export interface ValueBinding {
  readonly kind: "binding"
  readonly key: string
}
export const value = {
  bind(ref: ValueReference): ValueBinding {
    if (!isValueReference(ref) || ref.kind !== "context" || ref.select)
      throw new DocsError("DOCS_CONTEXT_UNAUTHORIZED", "Bind a whole writable context key.")
    return { kind: "binding", key: ref.key }
  },
  named: (key: string): ValueReference => ({ kind: "value", key }),
  context: (key: string | { id: string }): ValueReference => ({
    kind: "context",
    key: typeof key === "string" ? key : key.id,
  }),
  state: (key: string): ValueReference => ({ kind: "state", key }),
  data: (key: string): ValueReference => ({ kind: "data", key }),
  props: (key: string): ValueReference => ({ kind: "props", key }),
  entity: (key: string, select: string): ValueReference => ({ kind: "entity", key, select }),
  resource: (key: string, select?: string): ValueReference => ({ kind: "resource", key, select }),
  provider: (key: string, select?: string): ValueReference => ({ kind: "provider", key, select }),
  compute: (key: string, args?: ComputeArgument): ValueReference => ({
    kind: "compute",
    key,
    ...(args !== undefined && { args: args as JsonValue }),
  }),
}
export function parseValueReference(expression: string): ValueReference | undefined {
  const bare = /^([a-zA-Z_][\w-]*)(?:#([a-zA-Z_][\w.-]*))?$/.exec(expression.trim())
  if (bare) return { kind: "value", key: bare[1]!, ...(bare[2] && { select: bare[2] }) }
  const call = /^compute\(([^,()]+),([\s\S]*)\)(?:#([^#\s{}]+))?$/.exec(expression.trim())
  if (call) {
    try {
      let args: unknown
      try {
        args = JSON.parse(call[2]!)
      } catch {
        args = JSON.parse(decodeURIComponent(call[2]!))
      }
      const ref = {
        kind: "compute",
        key: decodeURIComponent(call[1]!),
        args,
        ...(call[3] && { select: decodeURIComponent(call[3]) }),
      }
      return isValueReference(ref) ? ref : undefined
    } catch {
      return undefined
    }
  }
  const m =
    /^(context|data|param|props|state|entity|resource|provider|compute)([.:])([^#\s{}]+)(?:#([^#\s{}]+))?$/.exec(
      expression.trim(),
    )
  if (m) return { kind: m[1] as Kind, key: m[3]!, ...(m[4] && { select: m[4] }) }
  const key = expression.trim()
  return /^[A-Za-z_$][\w$-]*$/.test(key) ? { kind: "data", key } : undefined
}
const encodePart = (part: string) =>
  encodeURIComponent(part).replace(
    /[!'()*_]/g,
    (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase(),
  )
export function valueToken(ref: ValueReference) {
  if (ref.args !== undefined) {
    if (!isValueReference(ref))
      throw new DocsError(
        "DOCS_VALUE_REFERENCE",
        "Expected JSON arguments for a registered computation.",
      )
    return (
      "{{compute(" +
      encodePart(ref.key) +
      "," +
      encodePart(canonicalJson(ref.args)) +
      ")" +
      (ref.select ? "#" + encodePart(ref.select) : "") +
      "}}"
    )
  }
  return (
    "{{" +
    (ref.kind === "value" ? "" : ref.kind + (ref.kind === "entity" ? ":" : ".")) +
    ref.key +
    (ref.select ? "#" + ref.select : "") +
    "}}"
  )
}
const explicitTokens =
  /\{\{(compute\((?:[^"()]|"(?:[^"\\]|\\.)*")*\)(?:#[^{}]*)?|(?:context|data|param|props|state|entity|resource|provider|compute)[.:][^{}]*?|compute\([^{}]*?)\}\}/g
const allTokens = /\{\{\s*([A-Za-z_$][\w$-]*(?:#[a-zA-Z_][\w.-]*)?)\s*\}\}/g
export const valueTokenPattern = (bare = false) =>
  new RegExp(bare ? explicitTokens.source + "|" + allTokens.source : explicitTokens.source, "g")
export const hasValueToken = (input: string, bare = true) => valueTokenPattern(bare).test(input)
export function interpolateValues(
  input: string,
  read: (reference: ValueReference) => JsonValue,
  location?: Location,
  data?: ReadonlySet<string>,
) {
  return input.replace(
    valueTokenPattern(true),
    (token, qualified: string | undefined, bare: string | undefined) => {
      const expression = qualified ?? bare ?? ""
      const ref: ValueReference | undefined =
        bare && data?.has(bare) ? { kind: "data", key: bare } : parseValueReference(expression)
      if (!ref)
        throw new DocsError(
          "DOCS_VALUE_REFERENCE",
          "Invalid value reference " + expression,
          location,
        )
      const result = read(ref)
      if (result !== null && typeof result === "object")
        throw new DocsError(
          "DOCS_VALUE_TYPE",
          "Select a scalar field for text: " + expression,
          location,
        )
      return String(result)
    },
  )
}
type Location = { source: string; line?: number }
export function resolveValue(
  ref: ValueReference,
  env: ValueEnvironment,
  at: Location,
  entity?: (id: string, selector?: string) => ValueResult,
): ValueResult {
  const visiting = new Set<string>()
  let remainingReads = 1024
  const provenance: Provenance[] = []
  const reads: ValueObservation[] = []
  const entities = new Set<string>()
  function path(object: unknown, field: string): JsonValue {
    let current = object
    for (const part of field.split(".")) {
      if (!part || !current || typeof current !== "object" || !Object.hasOwn(current, part))
        throw new DocsError("DOCS_VALUE_MISSING", "Unknown value field " + field, at)
      current = (current as Record<string, unknown>)[part]
    }
    if (!isJsonValue(current))
      throw new DocsError("DOCS_VALUE_TYPE", "Expected a JSON value at " + field, at)
    return current
  }
  function read(reference: ValueReference): JsonValue {
    if (!isValueReference(reference))
      throw new DocsError(
        "DOCS_VALUE_REFERENCE",
        "Invalid value reference or computation arguments.",
        at,
      )
    const id = valueToken(reference)
    if (visiting.has(id))
      throw new DocsError("DOCS_VALUE_CYCLE", [...visiting, id].join(" -> "), at)
    if (visiting.size >= 64 || --remainingReads < 0)
      throw new DocsError(
        "DOCS_VALUE_BUDGET",
        "Value resolution exceeded its depth or read limit.",
        at,
      )
    visiting.add(id)
    try {
      let result: ValueResult
      const { kind, key, select } = reference
      if (kind === "entity") {
        if (!entity)
          throw new DocsError("DOCS_VALUE_MISSING", "This host cannot resolve entity " + key, at)
        result = entity(key, select)
      } else if (kind === "provider" || kind === "compute") {
        const registry =
          kind === "provider" && env.providers && Object.hasOwn(env.providers, key)
            ? env.providers
            : env.computed
        if (!registry || !Object.hasOwn(registry, key))
          throw new DocsError("DOCS_VALUE_MISSING", "Unknown value provider " + key, at)
        function argument(input: JsonValue): JsonValue {
          if (isValueReference(input)) return read(input)
          if (Array.isArray(input)) return input.map(argument)
          if (input && typeof input === "object")
            return Object.fromEntries(
              Object.entries(input).map(([name, value]) => [name, argument(value)]),
            )
          return input
        }
        try {
          const invocation =
            kind === "compute" && reference.args !== undefined
              ? { ...reference, args: argument(reference.args) }
              : reference
          result = registry[key]!(invocation, read)
        } catch (error) {
          if (registry === env.providers) throw error
          if (error instanceof DocsError) {
            if (error.location.source) throw error
            throw new DocsError(
              error.code,
              error.message,
              { ...at, ...error.location },
              error.fixes,
            )
          }
          throw new DocsError(
            "DOCS_VALUE_COMPUTE",
            "Computation " +
              key +
              " failed: " +
              (error instanceof Error ? error.message : String(error)),
            at,
          )
        }
      } else {
        const data =
          kind === "context"
            ? env.context
            : kind === "value"
              ? env.named
              : kind === "param"
                ? env.params
                : kind === "props"
                  ? env.props
                  : kind === "state"
                    ? env.state
                    : kind === "resource"
                      ? env.resources
                      : env.data
        if (kind === "value" && !Object.hasOwn(env.named ?? {}, key))
          throw new DocsError("DOCS_VALUE_MISSING", "Unknown scoped value " + key + ".", at)
        const base =
          data && typeof data === "object" && Object.hasOwn(data, key)
            ? (data as Record<string, JsonValue>)[key]!
            : path(data, key)
        const origin =
          kind === "value" && Object.hasOwn(env.namedOrigins ?? {}, key)
            ? env.namedOrigins![key]
            : undefined
        result = {
          value: select ? path(base, select) : base,
          ...(origin && { provenance: [origin] }),
        }
      }
      if (!isJsonValue(result.value))
        throw new DocsError("DOCS_VALUE_TYPE", "Expected a JSON value from " + id, at)
      reads.push(...(result.reads ?? []), {
        ref: reference,
        value: result.value,
        ...(result.variant && { variant: result.variant }),
      })
      provenance.push(...(result.provenance ?? []))
      for (const entity of result.entities ?? []) entities.add(entity)
      return result.value
    } finally {
      visiting.delete(id)
    }
  }
  return { value: read(ref), reads, provenance, entities: [...entities] }
}
