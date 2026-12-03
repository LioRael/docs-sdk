import { createMcpServer, operations, toolName } from "@docs-sdk-dev/cli"
import { defineCollection, defineTemplate, markdown } from "@docs-sdk-dev/core/authoring"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { apiModules } from "./api-modules.js"

const source = "docs-sdk-official"
const template = defineTemplate<{ body: string }>({
  id: "official-reference-index",
  source,
  revision: "1",
  sections: { body: ({ data }) => markdown(data.body) },
})

export default defineExtension({
  id: "official/reference-index",
  version: "1",
  collections: [
    defineCollection({
      id: "official-api-index",
      scope: "reference/api",
      template,
      load: () => [
        {
          id: "module-index",
          title: "Public module index",
          description: "Find a declaration by its exact package and import path.",
          data: {
            body: [
              "These declarations describe the source distribution used to build this manual. Check [release compatibility](/reference/compatibility/) before using an import in an npm installation.",
              "| Import path |",
              "| --- |",
              ...Object.entries(apiModules).map(
                ([specifier, { id }]) => `| [\`${specifier}\`](/reference/api/${id}/) |`,
              ),
            ].join("\n"),
          },
        },
      ],
    }),
    defineCollection({
      id: "official-operation-index",
      scope: "reference/cli",
      template,
      load: () => {
        const defaultTools = createMcpServer({ root: ".", allow: ["read"] }).tools()
        const defaults = new Set(defaultTools.map((tool) => tool.name))
        const readTools = createMcpServer({ root: ".", advanced: true, allow: ["read"] }).tools()
        const reads = new Set(readTools.map((tool) => tool.name))
        return [
          {
            id: "operations",
            title: "Operations and local MCP tools",
            description: "Find built-in operations, their MCP names and required permissions.",
            data: {
              body: [
                "Run `docs operations` in the installed project to read the input and output schemas. Pass the operation ID to `docs op`, or use the tool name in an MCP client.",
                "",
                "The default profile exposes Context and Check. The advanced profile is read-only with `--advanced` and grants write tools with `--advanced --allow read,write`. A server can further restrict project-code execution. Enabled extensions can add extra operations to the advanced profile.",
                "",
                "| Operation | MCP tool | Local profile | Writes |",
                "| --- | --- | --- | --- |",
                ...operations.map((operation) => {
                  const name = toolName(operation.id)
                  const profile = defaults.has(name)
                    ? "Default"
                    : reads.has(name)
                      ? "Advanced"
                      : "Advanced with write permission"
                  const writes = operation.changes.map((value) => `\`${value}\``).join(", ")
                  return `| \`${operation.id}\` | \`${name}\` | ${profile} | ${writes || "None"} |`
                }),
              ].join("\n"),
            },
          },
        ]
      },
    }),
  ],
})
