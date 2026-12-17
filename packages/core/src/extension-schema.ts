import { DocsError } from "./model.js"
import type { StandardSchemaV1 } from "./frontmatter.js"
import { extensionAttributes, isJsonValue, type AttributeSchema } from "./content-schema.js"

export type DataSchema<Input = any, Output = any> = StandardSchemaV1<Input, Output> & {
  readonly jsonSchema?: unknown
  readonly outputJsonSchema?: unknown
}
export type InputOf<S> = S extends StandardSchemaV1<infer Input, unknown> ? Input : never
export type OutputOf<S> = S extends StandardSchemaV1<unknown, infer Output> ? Output : never

/** Portable wire contracts are required for published type discovery, including external validators. */
export function schemaDescriptor(schema: DataSchema, name: string) {
  function json(value: unknown) {
    if (
      (typeof value !== "boolean" &&
        (!value || typeof value !== "object" || Array.isArray(value))) ||
      !isJsonValue(value)
    )
      throw new DocsError(
        "DOCS_EXTENSION_SCHEMA",
        `Expected a portable JSON Schema for ${name}. Supply the wire contract with portableSchema().`,
      )
    return value
  }
  if (schema?.["~standard"]?.version !== 1 || typeof schema["~standard"].validate !== "function")
    throw new DocsError("DOCS_EXTENSION_SCHEMA", `Invalid Standard Schema for ${name}.`)
  return {
    schema: json(schema.jsonSchema),
    ...(schema.outputJsonSchema !== undefined && { outputSchema: json(schema.outputJsonSchema) }),
  }
}

/** Producer projections are synchronous; validated defaults must themselves be portable JSON. */
export function validateData<S extends DataSchema>(
  schema: S,
  input: unknown,
  name: string,
): OutputOf<S> {
  if (schema?.["~standard"]?.version !== 1 || typeof schema["~standard"].validate !== "function")
    throw new DocsError("DOCS_EXTENSION_SCHEMA", `Invalid Standard Schema for ${name}.`)
  const result = schema["~standard"].validate(input)
  if ("then" in result) {
    void Promise.resolve(result).catch(() => {})
    throw new DocsError(
      "DOCS_EXTENSION_SCHEMA",
      `The schema for ${name} must support synchronous projection.`,
    )
  }
  if (result.issues)
    throw new DocsError(
      "DOCS_EXTENSION_SCHEMA",
      `${name}: ${result.issues.map((issue) => issue.message).join(", ")}`,
    )
  if (!isJsonValue(result.value))
    throw new DocsError("DOCS_EXTENSION_SCHEMA", `${name} must produce portable JSON.`)
  return result.value as OutputOf<S>
}

export interface EntityDefinition<N extends string = string, S extends DataSchema = DataSchema> {
  name: N
  version: number
  schema: S
  migrations?: AttributeSchema["migrations"]
}
export function defineEntityType<const N extends string, S extends DataSchema>(
  definition: EntityDefinition<N, S>,
) {
  return definition
}
/** Validate and migrate published wire data on a copy before returning its typed view. */
export function readEntityData<S extends DataSchema>(
  type: EntityDefinition<string, S>,
  data: unknown,
  version: number,
): OutputOf<S> {
  if (!isJsonValue(data))
    throw new DocsError("DOCS_ENTITY_SCHEMA", `Expected portable JSON for ${type.name}.`)
  const attrs = extensionAttributes(
    { name: type.name, attrs: data, version },
    { version: type.version, validate: isJsonValue, migrations: type.migrations },
  )
  return validateData(type.schema, attrs, type.name)
}
