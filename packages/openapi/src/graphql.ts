import { defineSource } from "@docs-sdk-dev/core/sources"
import {
  buildASTSchema,
  GraphQLError,
  Kind,
  parse,
  print,
  Source,
  validateSchema,
  visit,
  type DefinitionNode,
  type DocumentNode,
} from "graphql"
import { DocsError, type EntityInput } from "@docs-sdk-dev/core"
import type { SourceContext } from "@docs-sdk-dev/core/sources"
import { pageId, referenceRecord } from "./schema-reference.js"
export { schemaReferenceTemplate } from "./schema-reference.js"

function definitionName(node: DefinitionNode) {
  if (node.kind === Kind.SCHEMA_DEFINITION || node.kind === Kind.SCHEMA_EXTENSION) return "<schema>"
  return node.kind === Kind.DIRECTIVE_DEFINITION
    ? "@" + node.name.value
    : "name" in node
      ? node.name?.value
      : undefined
}

/** Read local schema SDL. No resolver, database connection or GraphQL request is executed. */
export function graphql(file: string) {
  return defineSource({
    sourceId: "graphql",
    load: async ({ read, scope }: SourceContext) => {
      const input = await read(file)
      let document: DocumentNode
      try {
        document = parse(new Source(input.text, file))
        const executable = document.definitions.find(
          (node) =>
            node.kind === Kind.OPERATION_DEFINITION || node.kind === Kind.FRAGMENT_DEFINITION,
        )
        if (executable)
          throw new GraphQLError("Supply schema SDL, including type definitions and extensions.", {
            nodes: executable,
          })
        const errors = validateSchema(buildASTSchema(document))
        if (errors.length) throw errors[0]
      } catch (error) {
        throw new DocsError("DOCS_GRAPHQL_SCHEMA", (error as Error).message, {
          source: file,
          line: error instanceof GraphQLError ? error.locations?.[0]?.line : undefined,
        })
      }
      const definitions = new Map<string, DefinitionNode[]>()
      for (const node of document.definitions) {
        const name = definitionName(node)!
        const grouped = definitions.get(name) ?? []
        grouped.push(node)
        definitions.set(name, grouped)
      }
      return {
        records: [...definitions].map(([name, nodes]) => {
          const id =
            name === "<schema>"
              ? "schema-definition"
              : pageId(name.startsWith("@") ? "directive-" + name.slice(1) : name)
          const subject =
            "schema:" +
            scope +
            "/" +
            (name.startsWith("@")
              ? "directive/" + name.slice(1)
              : name === "<schema>"
                ? "schema/definition"
                : name)
          const excerpts = nodes.map((node) => input.text.slice(node.loc!.start, node.loc!.end))
          const origins = nodes.map((node) => ({
            source: file,
            revision: input.revision,
            symbol: name,
            range: { start: node.loc!.startToken.line, end: node.loc!.endToken.line },
          }))
          const description = nodes.flatMap((node) =>
            "description" in node && node.description ? [node.description.value] : [],
          )[0]
          const data = {
            name,
            kind: nodes[0]!.kind,
            definition: excerpts.join("\n\n"),
            language: "graphql" as const,
            subject,
            description,
          }
          const entities: EntityInput[] = []
          for (const node of nodes) {
            if (!("fields" in node)) continue
            for (const field of node.fields ?? []) {
              const refs = new Set<string>()
              visit(field, {
                NamedType(target) {
                  if (definitions.has(target.name.value))
                    refs.add("schema:" + scope + "/" + target.name.value)
                },
              })
              entities.push({
                id: "field:" + scope + "/" + name + "#" + field.name.value,
                type: "field",
                data: {
                  name: field.name.value,
                  type: print(field.type),
                  description: field.description?.value,
                  definition: print(field),
                },
                provenance: [
                  {
                    source: file,
                    revision: input.revision,
                    symbol: name + "." + field.name.value,
                    range: { start: field.loc!.startToken.line, end: field.loc!.endToken.line },
                  },
                ],
                relations: [...refs].map((target) => ({ type: "references", target })),
              })
            }
          }
          const root: EntityInput = {
            id: subject,
            type: "schema",
            data,
            provenance: origins,
            relations: entities.map((field, order) => ({
              type: "contains",
              target: field.id,
              order,
            })),
          }
          return referenceRecord(data, [root, ...entities], origins[0]!, id)
        }),
      }
    },
  })
}
