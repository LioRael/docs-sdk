import type { PortableSchema, SchemaInput, SchemaOutput } from "./schema.js"
import { schemaDescriptor } from "./extension-schema.js"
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
type AnySchema = PortableSchema<any, any>
type LegacySchema = JsonSchema & { "~standard"?: never }
type Definition<I, O, H, In, Out> = Omit<Operation<I, O, H>, "input" | "output" | "run"> & {
  input: In
  output: Out
  run: (input: I, host: H) => Promise<O>
}
type PortableDefinition<I extends AnySchema, O extends AnySchema, H> = Definition<
  NoInfer<SchemaOutput<I>>,
  NoInfer<SchemaInput<O>>,
  H,
  I,
  O
>

// Project config and host dispatch may import separate copies of Core.
const runtimeSchemas = Symbol.for("@docs-sdk-dev/core/operation-schemas")
type SchemaBacked = { [runtimeSchemas]?: { input?: AnySchema; output?: AnySchema } }
declare const wireTypes: unique symbol
type TypedOperation<I, O, H, Wire, Result> = Operation<I, O, H> & {
  readonly [wireTypes]: [Wire, Result]
}
type PortableOperation<I extends AnySchema, O extends AnySchema, H> = TypedOperation<
  SchemaOutput<I>,
  SchemaInput<O>,
  H,
  SchemaInput<I>,
  SchemaOutput<O>
>

/** Raw JSON Schema uses the handler's types. Portable schemas infer both sides of each transform. */
export function defineOperation<I, O, H>(
  definition: Definition<I, O, H, LegacySchema, LegacySchema>,
): Operation<I, O, H>
export function defineOperation<I extends AnySchema, O extends AnySchema, H>(
  definition: PortableDefinition<I, O, H>,
): PortableOperation<I, O, H>
export function defineOperation<I extends AnySchema, O, H>(
  definition: Definition<NoInfer<SchemaOutput<I>>, O, H, I, LegacySchema>,
): TypedOperation<SchemaOutput<I>, O, H, SchemaInput<I>, O>
export function defineOperation<I, O extends AnySchema, H>(
  definition: Definition<I, NoInfer<SchemaInput<O>>, H, LegacySchema, O>,
): TypedOperation<I, SchemaInput<O>, H, I, SchemaOutput<O>>
export function defineOperation(
  definition: Definition<any, any, any, AnySchema | LegacySchema, AnySchema | LegacySchema>,
) {
  const { input, output } = definition
  function validator(schema: AnySchema | LegacySchema, side: string) {
    if (!("~standard" in schema)) return
    const portable = schema as AnySchema
    schemaDescriptor(portable, definition.id + "." + side)
    return portable
  }
  const inputValidator = validator(input, "input")
  const outputValidator = validator(output, "output")
  if (!inputValidator && !outputValidator) return definition
  const operation = {
    ...definition,
    input: inputValidator ? inputValidator.jsonSchema : input,
    output: outputValidator
      ? (outputValidator.outputJsonSchema ?? outputValidator.jsonSchema)
      : output,
  }
  Object.defineProperty(operation, runtimeSchemas, {
    value: { input: inputValidator, output: outputValidator },
  })
  return operation
}

/** Compatibility entry for callers that declare both schemas with Standard Schema. */
export const defineTypedOperation: <I extends AnySchema, O extends AnySchema, H>(
  definition: PortableDefinition<I, O, H>,
) => PortableOperation<I, O, H> = defineOperation

type ClientInput<D extends Operation> = D extends { readonly [wireTypes]: [infer I, unknown] }
  ? I
  : Parameters<D["run"]>[0]
type ClientOutput<D extends Operation> = D extends { readonly [wireTypes]: [unknown, infer O] }
  ? O
  : Awaited<ReturnType<D["run"]>>

export function createOperationClient<H>(
  registry: readonly Operation<any, any, H>[],
  options: Parameters<typeof executeOperation<H>>[2],
) {
  return {
    async run<D extends Operation<any, any, H>>(
      operation: D,
      input: NoInfer<ClientInput<D>>,
    ): Promise<OperationResponse<ClientOutput<D>>> {
      if (registry.find((item) => item.id === operation.id) !== operation)
        throw new DocsError(
          "DOCS_OPERATION_UNKNOWN",
          "The descriptor does not belong to this registry.",
        )
      return executeOperation(
        registry,
        { operation: operation.id, version: operation.version, input },
        options,
      ) as Promise<OperationResponse<ClientOutput<D>>>
    },
  }
}

function schemaIssues(
  issues: readonly StandardSchemaV1.Issue[],
  prefix: string,
  code: string,
): Diagnostic[] {
  return issues.map((issue) => ({
    code,
    severity: "error",
    message: issue.message,
    field: [
      prefix,
      ...(issue.path ?? []).map((part) =>
        typeof part === "object" ? String(part.key) : String(part),
      ),
    ].join("."),
  }))
}

export interface SchemaIssue {
  path: string
  message: string
}

const typeOf = (value: unknown): JsonType =>
  value === null
    ? "null"
    : Array.isArray(value)
      ? "array"
      : Number.isInteger(value)
        ? "integer"
        : (typeof value as JsonType)

export function validateSchema(schema: JsonSchema, value: unknown, path = "input"): SchemaIssue[] {
  const issues: SchemaIssue[] = []
  if (schema.type) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type]
    const actual = typeOf(value)
    if (!allowed.includes(actual) && !(actual === "integer" && allowed.includes("number")))
      return [{ path, message: `Expected ${allowed.join(" or ")}, got ${actual}.` }]
  }
  if (
    schema.oneOf &&
    schema.oneOf.filter((option) => !validateSchema(option, value, path).length).length !== 1
  )
    issues.push({ path, message: "Expected exactly one of the declared alternatives." })
  if (schema.enum && !schema.enum.some((item) => canonicalJson(item) === canonicalJson(value)))
    issues.push({
      path,
      message: `Expected one of ${schema.enum.map((item) => JSON.stringify(item)).join(", ")}.`,
    })
  if (typeof value === "number" && schema.minimum !== undefined && value < schema.minimum)
    issues.push({ path, message: `Expected at least ${schema.minimum}.` })
  if (typeof value === "number" && schema.maximum !== undefined && value > schema.maximum)
    issues.push({ path, message: `Expected at most ${schema.maximum}.` })
  if (typeof value === "string") {
    if (schema.minLength !== undefined && [...value].length < schema.minLength)
      issues.push({
        path,
        message: `Expected at least ${schema.minLength} character${schema.minLength === 1 ? "" : "s"}.`,
      })
    if (schema.pattern && !new RegExp(schema.pattern).test(value))
      issues.push({ path, message: `Expected to match ${schema.pattern}.` })
  }
  if (Array.isArray(value) && schema.items)
    value.forEach((item, index) =>
      issues.push(...validateSchema(schema.items!, item, `${path}.${index}`)),
    )
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    for (const [property, required] of Object.entries(schema.dependentRequired ?? {})) {
      if (Object.hasOwn(record, property))
        for (const key of required)
          if (!Object.hasOwn(record, key))
            issues.push({ path: `${path}.${key}`, message: `Required with ${property}.` })
    }
    for (const key of schema.required ?? [])
      if (!Object.hasOwn(record, key)) issues.push({ path: `${path}.${key}`, message: "Required." })
    for (const [key, item] of Object.entries(record)) {
      const property =
        schema.properties && Object.hasOwn(schema.properties, key)
          ? schema.properties[key]
          : undefined
      if (property) issues.push(...validateSchema(property, item, `${path}.${key}`))
      else if (schema.additionalProperties === false)
        issues.push({ path: `${path}.${key}`, message: "Unknown field." })
      else if (typeof schema.additionalProperties === "object")
        issues.push(...validateSchema(schema.additionalProperties, item, `${path}.${key}`))
    }
  }
  return issues
}

export interface OperationRequest {
  operation: string
  version?: number
  input?: unknown
}
export interface Diagnostic {
  code: string
  severity: "error"
  message: string
  [location: string]: unknown
}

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
export async function executeOperation<Host>(
  registry: readonly Operation<any, any, Host>[],
  request: OperationRequest,
  options: {
    host: Host
    allow: readonly OperationEffect[]
    allowProjectCode?: boolean
    digest: (text: string) => string
    now?: () => number
    onAudit?: (record: AuditRecord) => void | Promise<void>
  },
): Promise<OperationResponse> {
  const now = options.now ?? (() => performance.now())
  const started = now()
  const input = request?.input === undefined ? {} : request.input
  const requestDigest = options.digest(
    canonicalJson({ operation: request?.operation, version: request?.version, input }),
  )
  const operation = registry.find((item) => item.id === request?.operation)
  const respond = (
    status: OperationResponse["status"],
    diagnostics: Diagnostic[],
    result?: unknown,
  ): OperationResponse => ({
    schemaVersion: 1,
    operation: String(request?.operation),
    version: operation?.version ?? null,
    effect: operation?.effect ?? null,
    status,
    ...(result === undefined ? {} : { result }),
    diagnostics,
    audit: { request: requestDigest, durationMs: Number((now() - started).toFixed(2)) },
  })
  const error = (
    code: string,
    message: string,
    extra: Record<string, unknown> = {},
  ): Diagnostic => ({ code, severity: "error", message, ...extra })

  if (!operation)
    return respond("invalid", [
      error("DOCS_OPERATION_UNKNOWN", `Unknown operation ${String(request?.operation)}.`, {
        available: registry.map((item) => item.id),
      }),
    ])
  // State-changing operations are recorded however they end, including denied and rejected requests.
  const finish = async (response: OperationResponse) => {
    if (operation.changes.length && options.onAudit)
      await options.onAudit({
        operation: operation.id,
        version: operation.version,
        effect: operation.effect,
        changes: operation.changes,
        request: requestDigest,
        status: response.status,
        diagnostics: response.diagnostics.map((item) => item.code),
      })
    return response
  }
  if (request.version !== undefined && request.version !== operation.version)
    return finish(
      respond("invalid", [
        error(
          "DOCS_OPERATION_VERSION",
          `${operation.id} is version ${operation.version}, not ${request.version}.`,
        ),
      ]),
    )
  if (!options.allow.includes(operation.effect))
    return finish(
      respond("denied", [
        error(
          "DOCS_OPERATION_DENIED",
          `${operation.id} has effect ${operation.effect}, which this caller does not allow.`,
        ),
      ]),
    )
  if (options.allowProjectCode === false && operation.projectCode !== "none")
    return finish(
      respond("denied", [
        error(
          "DOCS_PROJECT_CODE_DENIED",
          `${operation.id} requires permission to execute project code.`,
        ),
      ]),
    )
  const issues = validateSchema(operation.input, input)
  if (issues.length)
    return finish(
      respond(
        "invalid",
        issues.map((issue) => error("DOCS_OPERATION_INPUT", issue.message, { field: issue.path })),
      ),
    )

  let response: OperationResponse
  try {
    const schemas = (operation as SchemaBacked)[runtimeSchemas]
    const parsed = schemas?.input
      ? await schemas.input["~standard"].validate(input)
      : { value: input }
    if (parsed.issues)
      return finish(
        respond("invalid", schemaIssues(parsed.issues, "input", "DOCS_OPERATION_INPUT")),
      )
    const result = await operation.run(parsed.value, options.host)
    const projected = schemas?.output
      ? await schemas.output["~standard"].validate(result)
      : { value: result }
    if (projected.issues)
      return finish(
        respond("error", schemaIssues(projected.issues, "result", "DOCS_OPERATION_OUTPUT")),
      )
    const problems = validateSchema(operation.output, projected.value, "result")
    response = problems.length
      ? respond(
          "error",
          problems.map((issue) =>
            error(
              "DOCS_OPERATION_OUTPUT",
              `Result breaks the ${operation.id} contract: ${issue.message}`,
              { field: issue.path },
            ),
          ),
        )
      : respond("ok", [], projected.value)
  } catch (cause) {
    response = respond("error", [
      isDocsError(cause)
        ? (cause.diagnostic() as Diagnostic)
        : error("DOCS_OPERATION_FAILED", cause instanceof Error ? cause.message : String(cause)),
    ])
  }
  return finish(response)
}
