import { canonicalJson } from "./semantic.js"
import type { StandardSchemaV1 } from "./frontmatter.js"
import { isJsonValue } from "@docs-sdk-dev/reader/content-schema"

export interface PortableSchema<Input, Output = Input> extends StandardSchemaV1<Input, Output> {
  readonly jsonSchema: JsonSchema
  readonly outputJsonSchema?: JsonSchema
}
/** Read an explicit wire contract or ask a Standard JSON Schema validator to project it. */
export function projectJsonSchema(
  schema:
    | (StandardSchemaV1 & { readonly jsonSchema?: unknown; readonly outputJsonSchema?: unknown })
    | undefined,
  direction: "input" | "output",
): unknown {
  const explicit = direction === "input" ? schema?.jsonSchema : schema?.outputJsonSchema
  if (explicit !== undefined) return explicit
  const conversion = schema?.["~standard"]?.jsonSchema
  if (conversion) {
    try {
      const result = conversion[direction]({ target: "draft-2020-12" })
      if (result && !Array.isArray(result) && typeof result === "object" && isJsonValue(result))
        return result
    } catch {
      // A validator can support native inputs or transforms that have no portable representation.
    }
  }
  if (direction === "output" && !conversion) return schema?.jsonSchema
}

type AnySchema = PortableSchema<unknown, unknown>
export type SchemaInput<S extends AnySchema> = NonNullable<S["~standard"]["types"]>["input"]
export type SchemaOutput<S extends AnySchema> = NonNullable<S["~standard"]["types"]>["output"]

/** Attach a portable wire contract to an existing Standard Schema validator. */
export function portableSchema<I, O>(
  validator: StandardSchemaV1<I, O>,
  jsonSchema: JsonSchema,
  outputJsonSchema?: JsonSchema,
): PortableSchema<I, O> {
  return {
    "~standard": validator["~standard"],
    jsonSchema,
    ...(outputJsonSchema && { outputJsonSchema }),
  }
}

function standardIssues(issues: { path: string; message: string }[]) {
  return issues.map((issue) => ({ message: issue.message, path: issue.path.split(".").slice(1) }))
}

/** Use a JSON Schema as a Standard Schema validator with an identity transform. */
export function fromJsonSchema<T>(jsonSchema: JsonSchema): PortableSchema<T> {
  return portableSchema<T, T>(
    {
      "~standard": {
        vendor: "docs-sdk",
        version: 1,
        validate(value) {
          const issues = validateSchema(jsonSchema, value)
          return issues.length ? { issues: standardIssues(issues) } : { value: value as T }
        },
      },
    },
    jsonSchema,
  )
}

type Fields = Record<string, AnySchema>
type OptionalKeys<F extends Fields> = {
  [K in keyof F]: F[K] extends { optional: true } ? K : never
}[keyof F]
type ObjectValue<F extends Fields, Mode extends "input" | "output"> = {
  [K in Exclude<keyof F, OptionalKeys<F>>]: NonNullable<F[K]["~standard"]["types"]>[Mode]
} & { [K in OptionalKeys<F>]?: NonNullable<F[K]["~standard"]["types"]>[Mode] }

type Member = readonly [string | number, AnySchema, unknown]

function validateMembers<T>(
  members: Member[],
  assemble: (pairs: [string | number, unknown][]) => T,
) {
  const pairs: [string | number, unknown][] = []
  const issues: StandardSchemaV1.Issue[] = []
  function accept(key: string | number, result: StandardSchemaV1.Result<unknown>) {
    if (result.issues)
      for (const issue of result.issues)
        issues.push({ ...issue, path: [key, ...(issue.path ?? [])] })
    else pairs.push([key, result.value])
  }
  function visit(start: number): StandardSchemaV1.Result<T> | Promise<StandardSchemaV1.Result<T>> {
    for (let i = start; i < members.length; i++) {
      const [key, schema, value] = members[i]!
      const parsed = schema["~standard"].validate(value)
      if ("then" in parsed)
        return parsed.then((result) => {
          accept(key, result)
          return visit(i + 1)
        })
      accept(key, parsed)
    }
    return issues.length ? { issues } : { value: assemble(pairs) }
  }
  return visit(0)
}

export const schema = {
  string: () => fromJsonSchema<string>({ type: "string" }),
  number: () => fromJsonSchema<number>({ type: "number" }),
  boolean: () => fromJsonSchema<boolean>({ type: "boolean" }),
  literal: <const T extends string | number | boolean | null>(value: T) =>
    fromJsonSchema<T>({ enum: [value] }),
  enum: <const T extends readonly [string, ...string[]]>(values: T) =>
    fromJsonSchema<T[number]>({ enum: values }),
  optional: <S extends AnySchema>(value: S) => ({ ...value, optional: true as const }),
  array<S extends AnySchema>(item: S): PortableSchema<SchemaInput<S>[], SchemaOutput<S>[]> {
    const jsonSchema: JsonSchema = { type: "array", items: item.jsonSchema }
    return portableSchema<SchemaInput<S>[], SchemaOutput<S>[]>(
      {
        "~standard": {
          version: 1,
          vendor: "docs-sdk",
          validate(value) {
            if (!Array.isArray(value)) return { issues: [{ message: "Expected array." }] }
            return validateMembers(
              value.map((member, i) => [i, item, member]),
              (pairs) => pairs.map(([, value]) => value),
            )
          },
        },
      },
      jsonSchema,
      item.outputJsonSchema && { type: "array", items: item.outputJsonSchema },
    )
  },
  object<const F extends Fields>(
    fields: F,
  ): PortableSchema<ObjectValue<F, "input">, ObjectValue<F, "output">> {
    const entries = Object.entries(fields)
    const jsonSchema: JsonSchema = {
      type: "object",
      properties: Object.fromEntries(entries.map(([key, field]) => [key, field.jsonSchema])),
      required: entries
        .filter(([, field]) => !("optional" in field && field.optional === true))
        .map(([key]) => key),
      additionalProperties: false,
    }
    return portableSchema<ObjectValue<F, "input">, ObjectValue<F, "output">>(
      {
        "~standard": {
          version: 1,
          vendor: "docs-sdk",
          validate(value) {
            const issues = validateSchema(jsonSchema, value)
            if (issues.length) return { issues: standardIssues(issues) }
            const members: Member[] = entries
              .filter(([key]) => Object.hasOwn(value as object, key))
              .map(([key, field]) => [key, field, (value as Record<string, unknown>)[key]])
            return validateMembers(
              members,
              (pairs) => Object.fromEntries(pairs) as ObjectValue<F, "output">,
            )
          },
        },
      },
      jsonSchema,
      entries.some(([, field]) => field.outputJsonSchema)
        ? {
            ...jsonSchema,
            properties: Object.fromEntries(
              entries.map(([key, field]) => [key, field.outputJsonSchema ?? field.jsonSchema]),
            ),
          }
        : undefined,
    )
  },
}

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
  if (typeof value === "number" && !Number.isFinite(value))
    return [{ path, message: "Expected a finite JSON number." }]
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
