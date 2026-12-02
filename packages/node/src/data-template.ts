import { DocsError, validateSchema, type JsonSchema, type Template } from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"

const name: JsonSchema = { type: "string", minLength: 1 }
const format: JsonSchema = {
  type: "object", additionalProperties: false, required: ["id", "sections"],
  properties: { id: name, sections: { type: "array", items: {
    type: "object", additionalProperties: false, required: ["id"],
    oneOf: [{ required: ["field"] }, { required: ["markdown"] }],
    properties: { id: name, title: name, required: { type: "boolean" }, field: name, markdown: { type: "string" } },
  } } },
}
type Section = { id: string; title?: string; required?: boolean; field?: string; markdown?: string }
type Data = Record<string, string>

/** A registry template can ship Markdown and named data fields without a module loader. */
export function dataTemplate(bytes: string, source: string): Template<Data> {
  let value
  try { value = JSON.parse(bytes) } catch { throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Expected a JSON template.", { source }) }
  const problem = validateSchema(format, value, "template")[0]
  if (problem) throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", problem.message, { source, field: problem.path })
  const sections: Section[] = value.sections
  const fields = sections.filter(section => section.field !== undefined)
  const jsonSchema = { type: "object" as const, properties: Object.fromEntries(fields.map(section => [section.field!, { type: "string" as const }])),
    required: fields.filter(section => section.required).map(section => section.field!) }
  return defineTemplate<Data>({ id: value.id, source, jsonSchema,
    schema: { "~standard": { version: 1, vendor: "docs-sdk", validate(input) {
      const issues = validateSchema(jsonSchema, input, "data").map(issue => ({
        message: issue.message, path: issue.path === "data" ? [] : [issue.path.slice(5)],
      }))
      return issues.length ? { issues } : { value: input as Data }
    } } },
    sections: sections.map(({ id, title, required, markdown, field }) => ({ id, title, required,
      build({ data, source: entry }) {
        if (field === undefined) return { markdown: markdown!, source }
        return Object.hasOwn(data, field) ? { markdown: data[field]!, source: entry } : null
      },
    })),
  })
}
