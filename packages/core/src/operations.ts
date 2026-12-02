import type { PortableSchema, SchemaInput, SchemaOutput } from "./schema.js"
import type { StandardSchemaV1 } from "./frontmatter.js"
import { DocsError, isDocsError } from "./model.js"
import { canonicalJson } from "./semantic.js"

/**
 * The JSON Schema subset operation contracts use. Validation covers exactly these keywords; anything else in a
 * schema is documentation only.
 */
export interface JsonSchema {
  type?: JsonType | JsonType[]
  description?: string
  oneOf?: readonly JsonSchema[]
  dependentRequired?: Readonly<Record<string, readonly string[]>>
  properties?: Record<string, JsonSchema>
  required?: readonly string[]
  additionalProperties?: boolean | JsonSchema
  items?: JsonSchema
  enum?: readonly unknown[]
  pattern?: string
  maximum?: number
  minimum?: number
  minLength?: number
}
type JsonType = "object" | "array" | "string" | "number" | "integer" | "boolean" | "null"

/** `read` never changes project sources or published output. `write` may, and must be allowed explicitly. */
export type OperationEffect = "read" | "write"
/** What state an operation changes. Host state is private bookkeeping such as saved plans. */
export type OperationState = "sources" | "output" | "host-state"

export interface Operation<Input = any, Output = any, Host = unknown> {
  id: string
  version: number
  summary: string
  effect: OperationEffect
  changes: readonly OperationState[]
  /** SDK state the operation may consult across supported inputs. Omission means undeclared.
   * Upstream includes a repository outside the project. User code and runtime dependencies are outside this inventory. */
  reads?: readonly (OperationState | "upstream")[]
  /** Whether the operation can evaluate user-owned project modules. Unspecified operations require trust. */
  projectCode?: "none" | "required"
  /** Repeating the same request cannot change state twice. */
  idempotent: boolean
  input: JsonSchema
  output: JsonSchema
  run(input: Input, host: Host): Promise<Output>
}
export const defineOperation = <Input, Output, Host>(operation: Operation<Input, Output, Host>) => operation

type AnySchema = PortableSchema<any, any>
// Project config and host dispatch may import separate copies of Core.
const runtimeSchemas = Symbol.for("@docs-sdk-dev/core/operation-schemas")
type SchemaBacked = { [runtimeSchemas]?: { input: AnySchema; output: AnySchema } }
declare const wireTypes: unique symbol
type TypedOperation<I, O, H, Wire, Result> = Operation<I, O, H> & { readonly [wireTypes]?: [Wire, Result] }

/** Standard Schema supplies the implementation types and validation; discovery exposes only JSON Schema. */
export function defineTypedOperation<I extends AnySchema, O extends AnySchema, H>(
  definition: Omit<Operation<SchemaOutput<I>, SchemaInput<O>, H>, "input" | "output"> & { input: I; output: O }
): TypedOperation<SchemaOutput<I>, SchemaInput<O>, H, SchemaInput<I>, SchemaOutput<O>> {
  const { input, output, ...rest } = definition
  const operation = { ...rest, input: input.jsonSchema, output: output.outputJsonSchema ?? output.jsonSchema }
  Object.defineProperty(operation, runtimeSchemas, { value: { input, output } })
  return operation
}

export function createOperationClient<H>(registry: readonly Operation<any, any, H>[], options: Parameters<typeof executeOperation<H>>[2]) {
  return {
    async run<I, O, Wire, Result>(operation: TypedOperation<I, O, H, Wire, Result>, input: NoInfer<Wire>): Promise<OperationResponse<Result>> {
      if (registry.find(item => item.id === operation.id) !== operation) throw new DocsError("DOCS_OPERATION_UNKNOWN", "The descriptor does not belong to this registry.")
      return executeOperation(registry, { operation: operation.id, version: operation.version, input }, options) as Promise<OperationResponse<Result>>
    },
  }
}

function schemaIssues(issues: readonly StandardSchemaV1.Issue[], prefix: string, code: string): Diagnostic[] {
  return issues.map(issue => ({ code, severity: "error", message: issue.message,
    field: [prefix, ...(issue.path ?? []).map(part => typeof part === "object" ? String(part.key) : String(part))].join(".") }))
}

export interface SchemaIssue { path: string; message: string }

const typeOf = (value: unknown): JsonType => value === null ? "null" : Array.isArray(value) ? "array"
  : Number.isInteger(value) ? "integer" : typeof value as JsonType

export function validateSchema(schema: JsonSchema, value: unknown, path = "input"): SchemaIssue[] {
  const issues: SchemaIssue[] = []
  if (schema.type) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type]
    const actual = typeOf(value)
    if (!allowed.includes(actual) && !(actual === "integer" && allowed.includes("number")))
      return [{ path, message: `Expected ${allowed.join(" or ")}, got ${actual}.` }]
  }
  if (schema.oneOf && schema.oneOf.filter(option => !validateSchema(option, value, path).length).length !== 1)
    issues.push({ path, message: "Expected exactly one of the declared alternatives." })
  if (schema.enum && !schema.enum.some(item => canonicalJson(item) === canonicalJson(value)))
    issues.push({ path, message: `Expected one of ${schema.enum.map(item => JSON.stringify(item)).join(", ")}.` })
  if (typeof value === "number" && schema.minimum !== undefined && value < schema.minimum)
    issues.push({ path, message: `Expected at least ${schema.minimum}.` })
  if (typeof value === "number" && schema.maximum !== undefined && value > schema.maximum)
    issues.push({ path, message: `Expected at most ${schema.maximum}.` })
  if (typeof value === "string") {
    if (schema.minLength !== undefined && [...value].length < schema.minLength)
      issues.push({ path, message: `Expected at least ${schema.minLength} character${schema.minLength === 1 ? "" : "s"}.` })
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) issues.push({ path, message: `Expected to match ${schema.pattern}.` })
  }
  if (Array.isArray(value) && schema.items) value.forEach((item, index) => issues.push(...validateSchema(schema.items!, item, `${path}.${index}`)))
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    for (const [property, required] of Object.entries(schema.dependentRequired ?? {})) {
      if (Object.hasOwn(record, property)) for (const key of required)
        if (!Object.hasOwn(record, key)) issues.push({ path: `${path}.${key}`, message: `Required with ${property}.` })
    }
    for (const key of schema.required ?? []) if (!Object.hasOwn(record, key)) issues.push({ path: `${path}.${key}`, message: "Required." })
    for (const [key, item] of Object.entries(record)) {
      const property = schema.properties && Object.hasOwn(schema.properties, key) ? schema.properties[key] : undefined
      if (property) issues.push(...validateSchema(property, item, `${path}.${key}`))
      else if (schema.additionalProperties === false) issues.push({ path: `${path}.${key}`, message: "Unknown field." })
      else if (typeof schema.additionalProperties === "object") issues.push(...validateSchema(schema.additionalProperties, item, `${path}.${key}`))
    }
  }
  return issues
}

export interface OperationRequest { operation: string; version?: number; input?: unknown }
export interface Diagnostic { code: string; severity: "error"; message: string; [location: string]: unknown }

/** The stable envelope every entry point (SDK, CLI, Agent tool) returns. Domain outcomes live in `result`. */
export interface OperationResponse<Output = unknown> {
  schemaVersion: 1
  operation: string
  version: number | null
  effect: OperationEffect | null
  status: "ok" | "invalid" | "denied" | "error"
  result?: Output
  diagnostics: Diagnostic[]
  audit: { request: string; durationMs: number }
}

export interface AuditRecord {
  operation: string
  version: number
  effect: OperationEffect
  changes: readonly OperationState[]
  request: string
  status: OperationResponse["status"]
  diagnostics: string[]
}

/** What an Agent or CLI needs to choose and call an operation, without its implementation. */
export function describeOperations(registry: readonly Operation[]) {
  return registry.map(({ run: _run, ...contract }) => contract)
}

/**
 * Validate, authorize, run and record one operation. Failures become structured diagnostics in the envelope, never
 * thrown errors, so every caller handles one shape. Operations that change state are reported to `onAudit` however
 * the request ends.
 */
export async function executeOperation<Host>(registry: readonly Operation<any, any, Host>[], request: OperationRequest, options: {
  host: Host
  allow: readonly OperationEffect[]
  allowProjectCode?: boolean
  digest: (text: string) => string
  now?: () => number
  onAudit?: (record: AuditRecord) => void | Promise<void>
}): Promise<OperationResponse> {
  const now = options.now ?? (() => performance.now())
  const started = now()
  const input = request?.input === undefined ? {} : request.input
  const requestDigest = options.digest(canonicalJson({ operation: request?.operation, version: request?.version, input }))
  const operation = registry.find(item => item.id === request?.operation)
  const respond = (status: OperationResponse["status"], diagnostics: Diagnostic[], result?: unknown): OperationResponse => ({
    schemaVersion: 1, operation: String(request?.operation), version: operation?.version ?? null, effect: operation?.effect ?? null,
    status, ...(result === undefined ? {} : { result }), diagnostics, audit: { request: requestDigest, durationMs: Number((now() - started).toFixed(2)) },
  })
  const error = (code: string, message: string, extra: Record<string, unknown> = {}): Diagnostic =>
    ({ code, severity: "error", message, ...extra })

  if (!operation) return respond("invalid", [error("DOCS_OPERATION_UNKNOWN", `Unknown operation ${String(request?.operation)}.`,
    { available: registry.map(item => item.id) })])
  // State-changing operations are recorded however they end, including denied and rejected requests.
  const finish = async (response: OperationResponse) => {
    if (operation.changes.length && options.onAudit) await options.onAudit({ operation: operation.id, version: operation.version,
      effect: operation.effect, changes: operation.changes, request: requestDigest, status: response.status,
      diagnostics: response.diagnostics.map(item => item.code) })
    return response
  }
  if (request.version !== undefined && request.version !== operation.version)
    return finish(respond("invalid", [error("DOCS_OPERATION_VERSION", `${operation.id} is version ${operation.version}, not ${request.version}.`)]))
  if (!options.allow.includes(operation.effect))
    return finish(respond("denied", [error("DOCS_OPERATION_DENIED", `${operation.id} has effect ${operation.effect}, which this caller does not allow.`)]))
  if (options.allowProjectCode === false && operation.projectCode !== "none")
    return finish(respond("denied", [error("DOCS_PROJECT_CODE_DENIED", `${operation.id} requires permission to execute project code.`)]))
  const issues = validateSchema(operation.input, input)
  if (issues.length) return finish(respond("invalid", issues.map(issue => error("DOCS_OPERATION_INPUT", issue.message, { field: issue.path }))))

  let response: OperationResponse
  try {
    const schemas = (operation as SchemaBacked)[runtimeSchemas]
    const parsed = schemas ? await schemas.input["~standard"].validate(input) : { value: input }
    if (parsed.issues) return finish(respond("invalid", schemaIssues(parsed.issues, "input", "DOCS_OPERATION_INPUT")))
    const result = await operation.run(parsed.value, options.host)
    const projected = schemas ? await schemas.output["~standard"].validate(result) : { value: result }
    if (projected.issues) return finish(respond("error", schemaIssues(projected.issues, "result", "DOCS_OPERATION_OUTPUT")))
    const problems = validateSchema(operation.output, projected.value, "result")
    response = problems.length
      ? respond("error", problems.map(issue => error("DOCS_OPERATION_OUTPUT", `Result breaks the ${operation.id} contract: ${issue.message}`, { field: issue.path })))
      : respond("ok", [], projected.value)
  } catch (cause) {
    response = respond("error", [isDocsError(cause) ? cause.diagnostic() as Diagnostic
      : error("DOCS_OPERATION_FAILED", cause instanceof Error ? cause.message : String(cause))])
  }
  return finish(response)
}
