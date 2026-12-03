import { DocsError, type EntityInput, type Provenance, type Template } from "@docs-sdk-dev/core"
import type { SourceRecord } from "@docs-sdk-dev/core/authoring"

export type SchemaRecord = {
  name: string
  kind: string
  definition: string
  language: "graphql" | "yaml"
  subject: string
  description?: string
}
export const pageId = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

export function referenceRecord(
  data: SchemaRecord,
  entities: EntityInput[],
  provenance: Provenance,
  id = pageId(data.name),
): SourceRecord<SchemaRecord> {
  if (!id)
    throw new DocsError("DOCS_API_SOURCE", "The definition needs a valid document ID.", {
      source: provenance.source,
      field: data.name,
    })
  return {
    id,
    title: data.name,
    description: data.description,
    source: provenance.source,
    data,
    entities,
    provenance: [provenance],
  }
}

/** The checked source excerpt stays readable in all targets, including descriptions, directive arguments and examples. */
export function schemaReferenceTemplate(): Template<SchemaRecord> {
  return {
    id: "schema-reference",
    source: "@docs-sdk-dev/openapi",
    revision: "1",
    sections: [
      {
        id: "definition",
        title: "Definition",
        build({ data, source }) {
          const fence = "`".repeat(
            Math.max(
              3,
              ...Array.from(data.definition.matchAll(/`+/g), (match) => match[0].length + 1),
            ),
          )
          return {
            markdown: [
              data.description,
              fence + data.language + "\n" + data.definition + "\n" + fence,
            ]
              .filter(Boolean)
              .join("\n\n"),
            source,
            derivedFrom: [data.subject],
          }
        },
      },
    ],
  }
}
