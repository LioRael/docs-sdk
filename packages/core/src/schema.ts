import { validateSchema, type JsonSchema } from "./operations.js"
import type { StandardSchemaV1 } from "./frontmatter.js"

export interface PortableSchema<Input, Output = Input> extends StandardSchemaV1<Input, Output> {
  readonly jsonSchema: JsonSchema
}
type AnySchema = PortableSchema<any, any>
export type SchemaInput<S extends AnySchema> = NonNullable<S["~standard"]["types"]>["input"]
export type SchemaOutput<S extends AnySchema> = NonNullable<S["~standard"]["types"]>["output"]

/** Attach a portable wire contract to an existing Standard Schema validator. */
export function portableSchema<I, O>(validator: StandardSchemaV1<I, O>, jsonSchema: JsonSchema): PortableSchema<I, O> {
  return { "~standard": validator["~standard"], jsonSchema }
}

function standardIssues(issues: { path: string; message: string }[]) {
  return issues.map(issue => ({ message: issue.message, path: issue.path.split(".").slice(1) }))
}

function literalSchema<T>(jsonSchema: JsonSchema): PortableSchema<T> {
  return portableSchema<T, T>({ "~standard": { vendor: "docs-sdk", version: 1, validate(value) {
    const issues = validateSchema(jsonSchema, value)
    return issues.length ? { issues: standardIssues(issues) } : { value: value as T }
  } } }, jsonSchema)
}

type Fields = Record<string, AnySchema>
type OptionalKeys<F extends Fields> = { [K in keyof F]: F[K] extends { optional: true } ? K : never }[keyof F]
type ObjectValue<F extends Fields, Mode extends "input" | "output"> =
  { [K in Exclude<keyof F, OptionalKeys<F>>]: NonNullable<F[K]["~standard"]["types"]>[Mode] } &
  { [K in OptionalKeys<F>]?: NonNullable<F[K]["~standard"]["types"]>[Mode] }

export const schema = {
  string: () => literalSchema<string>({ type: "string" }),
  number: () => literalSchema<number>({ type: "number" }),
  boolean: () => literalSchema<boolean>({ type: "boolean" }),
  literal: <const T extends string | number | boolean | null>(value: T) => literalSchema<T>({ enum: [value] }),
  enum: <const T extends readonly [string, ...string[]]>(values: T) => literalSchema<T[number]>({ enum: values }),
  optional: <S extends AnySchema>(value: S) => ({ ...value, optional: true as const }),
  array<S extends AnySchema>(item: S): PortableSchema<SchemaInput<S>[], SchemaOutput<S>[]> {
    const jsonSchema: JsonSchema = { type: "array", items: item.jsonSchema }
    return portableSchema<SchemaInput<S>[], SchemaOutput<S>[]>({ "~standard": { version: 1, vendor: "docs-sdk", async validate(value) {
      if (!Array.isArray(value)) return { issues: [{ message: "Expected array." }] }
      const output = []
      for (const [index, member] of value.entries()) {
        const parsed = await item["~standard"].validate(member)
        if (parsed.issues) return { issues: parsed.issues.map(issue => ({ ...issue, path: [index, ...issue.path ?? []] })) }
        output.push(parsed.value)
      }
      return { value: output }
    } } }, jsonSchema)
  },
  object<const F extends Fields>(fields: F): PortableSchema<ObjectValue<F, "input">, ObjectValue<F, "output">> {
    const entries = Object.entries(fields)
    const jsonSchema: JsonSchema = { type: "object", properties: Object.fromEntries(entries.map(([key, field]) => [key, field.jsonSchema])),
      required: entries.filter(([, field]) => !("optional" in field && field.optional === true)).map(([key]) => key), additionalProperties: false }
    return portableSchema<ObjectValue<F, "input">, ObjectValue<F, "output">>({ "~standard": { version: 1, vendor: "docs-sdk", async validate(value) {
      const issues = validateSchema(jsonSchema, value)
      if (issues.length) return { issues: standardIssues(issues) }
      const output: [string, unknown][] = []
      for (const [key, field] of entries) {
        if (!Object.hasOwn(value as object, key)) continue
        const parsed = await field["~standard"].validate((value as Record<string, unknown>)[key])
        if (parsed.issues) return { issues: parsed.issues.map(issue => ({ ...issue, path: [key, ...issue.path ?? []] })) }
        output.push([key, parsed.value])
      }
      return { value: Object.fromEntries(output) as ObjectValue<F, "output"> }
    } } }, jsonSchema)
  },
}
