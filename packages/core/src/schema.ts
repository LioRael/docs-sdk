import { validateSchema, type JsonSchema } from "./operations.js"
import type { StandardSchemaV1 } from "./frontmatter.js"

export interface PortableSchema<Input, Output = Input> extends StandardSchemaV1<Input, Output> {
  readonly jsonSchema: JsonSchema
  readonly outputJsonSchema?: JsonSchema
}
type AnySchema = PortableSchema<any, any>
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

function literalSchema<T>(jsonSchema: JsonSchema): PortableSchema<T> {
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
  string: () => literalSchema<string>({ type: "string" }),
  number: () => literalSchema<number>({ type: "number" }),
  boolean: () => literalSchema<boolean>({ type: "boolean" }),
  literal: <const T extends string | number | boolean | null>(value: T) =>
    literalSchema<T>({ enum: [value] }),
  enum: <const T extends readonly [string, ...string[]]>(values: T) =>
    literalSchema<T[number]>({ enum: values }),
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
