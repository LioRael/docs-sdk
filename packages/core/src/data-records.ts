import { defineSource, type SourceInstance } from "./source.js"
import { type JsonValue, isJsonValue } from "./content-schema.js"
import type { StandardSchemaV1 } from "./frontmatter.js"
import { DocsError } from "./model.js"
import { schema } from "./schema.js"

type Row = Record<string, JsonValue>
interface Options {
  source: string
  id?: string
  title?: string
}
const optionsSchema = schema.object({
  source: schema.string(),
  id: schema.optional(schema.string()),
  title: schema.optional(schema.string()),
})

async function decode(text: string, source: string): Promise<unknown> {
  try {
    if (/\.json$/i.test(source)) return JSON.parse(text)
    if (/\.ya?ml$/i.test(source)) {
      const { parseDocument } = await import("yaml")
      const doc = parseDocument(text)
      if (doc.errors.length) throw doc.errors[0]
      const records: unknown = doc.toJS()
      JSON.stringify(records) // A YAML alias may point back to its parent. Published data is acyclic.
      return records
    }
    if (/\.csv$/i.test(source)) {
      const { parse } = await import("csv-parse/sync")
      return parse(text, {
        bom: true,
        skip_empty_lines: true,
        columns(headers: string[]) {
          if (headers.some((item) => !item.trim()) || new Set(headers).size !== headers.length)
            throw Error("CSV column names must be distinct and nonempty.")
          return headers
        },
      })
    }
    throw Error("Expected a JSON, YAML or CSV file.")
  } catch (error) {
    throw new DocsError(
      "DOCS_SOURCE_INVALID",
      error instanceof Error ? error.message : String(error),
      { source },
    )
  }
}

/** Read one captured table of records. CSV cells are strings; a record schema can normalize them. */
export function dataRecords(options: Options): SourceInstance<Row>
export function dataRecords<T>(
  options: Options,
  record: StandardSchemaV1<unknown, T>,
): SourceInstance<T>
export function dataRecords<T>(options: Options, record?: StandardSchemaV1<unknown, T>) {
  return defineSource({
    id: "data-records",
    options: optionsSchema,
    record,
    ...(!record && { cache: { version: "1", inputs: "context" as const } }),
    async load({ source, id: idKey = "id", title: titleKey = "title" }, context) {
      const file = await context.read(source)
      const items = await decode(file.text, source)
      if (!Array.isArray(items))
        throw new DocsError("DOCS_SOURCE_INVALID", "Expected an array of records.", { source })
      const ids = new Set<string>()
      return {
        records: items.map((row: unknown, index) => {
          const location = { source, field: String(index) }
          if (!row || typeof row !== "object" || Array.isArray(row) || !isJsonValue(row))
            throw new DocsError(
              "DOCS_SOURCE_INVALID",
              "Expected a JSON object for each record.",
              location,
            )
          const data = row as Row
          const id = Object.hasOwn(data, idKey) ? data[idKey] : undefined
          if (typeof id !== "string" || !id.trim() || ids.has(id))
            throw new DocsError("DOCS_SOURCE_INVALID", "Expected a distinct, nonempty text ID.", {
              ...location,
              field: index + "." + idKey,
            })
          ids.add(id)
          const title = Object.hasOwn(data, titleKey) ? data[titleKey] : id
          if (typeof title !== "string" || !title.trim())
            throw new DocsError("DOCS_SOURCE_INVALID", "Expected a text title.", {
              ...location,
              field: index + "." + titleKey,
            })
          return {
            id,
            title,
            source,
            data: data as T,
            provenance: [{ source, symbol: id, revision: file.revision, git: file.git }],
          }
        }),
      }
    },
  })(options)
}
