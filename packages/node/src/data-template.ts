import {
  DocsError,
  fromJsonSchema,
  validateSchema,
  type JsonSchema,
  type Template,
} from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { accessRules, type AccessRule } from "@docs-sdk-dev/core/access"

const name: JsonSchema = { type: "string", minLength: 1 }
const format: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["id", "sections"],
  properties: {
    id: name,
    sections: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        oneOf: [{ required: ["field"] }, { required: ["markdown"] }],
        properties: {
          id: name,
          title: name,
          required: { type: "boolean" },
          field: name,
          markdown: { type: "string" },
          access: {},
          when: {},
        },
      },
    },
  },
}
type Section = {
  id: string
  title?: string
  required?: boolean
  field?: string
  markdown?: string
  access?: AccessRule
  when?: import("@docs-sdk-dev/reader").Condition
}
type Data = Record<string, string>

/** A registry template can ship Markdown and named data fields without a module loader. */
export function dataTemplate(bytes: string, source: string): Template<Data> {
  let parsed: unknown
  try {
    parsed = JSON.parse(bytes)
  } catch {
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Expected a JSON template.", { source })
  }
  const problem = validateSchema(format, parsed, "template")[0]
  if (problem)
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", problem.message, {
      source,
      field: problem.path,
    })
  const value = parsed as { id: string; sections: Section[] }
  const sections = value.sections
  const fields = sections.filter((section) => section.field !== undefined)
  const jsonSchema = {
    type: "object" as const,
    properties: Object.fromEntries(
      fields.map((section) => [section.field!, { type: "string" as const }]),
    ),
    required: fields
      .filter((section) => section.required && section.when === undefined)
      .map((section) => section.field!),
  }
  return defineTemplate<Data>({
    id: value.id,
    source,
    schema: fromJsonSchema<Data>(jsonSchema),
    sections: sections.map(({ id, title, required, markdown, field, access, when }) => ({
      id,
      title,
      required,
      ...(when !== undefined && { when }),
      ...(access !== undefined && { access: accessRules(access, source)[0] }),
      build({ data, source: entry }) {
        if (field === undefined) return { markdown: markdown!, source }
        return Object.hasOwn(data, field) ? { markdown: data[field]!, source: entry } : null
      },
    })),
  })
}
