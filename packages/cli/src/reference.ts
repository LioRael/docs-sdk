import { defineSource, readDimensionData } from "@docs-sdk-dev/core/sources"
import { defineCollection, defineTemplate, markdown } from "@docs-sdk-dev/core/authoring"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { commands, utilityCommands } from "./commands.js"
import { operations } from "./operations.js"
import { createMcpServer, toolName } from "./mcp.js"

import { canonicalJson, DocsError, fromJsonSchema } from "@docs-sdk-dev/core"

const source = "@docs-sdk-dev/cli"
const template = defineTemplate<{ markdown: string }>({
  id: "command-table",
  source,
  revision: "cli-reference-v1",
  sections: { commands: ({ data }) => markdown(data.markdown) },
})

const operationTemplate = defineTemplate<{ markdown: string }>({
  id: "operation-index",
  source,
  revision: "cli-operations-v1",
  sections: { body: ({ data }) => markdown(data.markdown) },
})

const operationText = {
  title: "Operations and local MCP tools",
  description: "Find built-in operations, their MCP names and required permissions.",
  usage:
    "Run `docs operations` in the installed project to read the input and output schemas. Pass the operation ID to `docs op`, or use the tool name in an MCP client.",
  profiles:
    "The default profile exposes Context and Check. The advanced profile is read-only with `--advanced` and grants write tools with `--advanced --allow read,write`. A server can further restrict project-code execution. Enabled extensions can add extra operations to the advanced profile.",
  operation: "Operation",
  tool: "MCP tool",
  profile: "Local profile",
  writes: "Writes",
  default: "Default",
  advanced: "Advanced",
  writable: "Advanced with write permission",
  none: "None",
}

interface CommandText {
  title: string
  description: string
  command: string
  purpose: string
  summaries: Readonly<Record<string, string>>
  operations?: Partial<typeof operationText>
}

const text = { type: "string" } as const
const commandText = fromJsonSchema<CommandText>({
  type: "object",
  additionalProperties: false,
  required: ["title", "description", "command", "purpose", "summaries"],
  properties: {
    title: text,
    description: text,
    command: text,
    purpose: text,
    summaries: { type: "object", additionalProperties: text },
    operations: {
      type: "object",
      additionalProperties: false,
      properties: Object.fromEntries(Object.keys(operationText).map((key) => [key, text])),
    },
  },
})

/** Generate a command catalog from the installed CLI's command and operation registries. */
export function cliReference({
  scope = "cli",
  id = "commands",
  title = "Command catalog",
  locale,
  messages,
  operationIndex = false,
}: {
  scope?: string
  id?: string
  title?: string
  locale?: string
  messages?: string
  operationIndex?: boolean
} = {}) {
  const summaries = new Map(operations.map((operation) => [operation.id, operation.summary]))
  const catalog = [
    ...utilityCommands.map((command) => ({ ...command, operation: "cli." + command.name })),
    ...commands.map((command) => ({ ...command, summary: summaries.get(command.operation)! })),
  ]
  const variants = async (host: Parameters<typeof readDimensionData<CommandText>>[0]) => {
    const defaults: CommandText = {
      title,
      description: "Look up CLI commands, accepted arguments and their purpose.",
      command: "Command",
      purpose: "Purpose",
      operations: operationText,
      summaries: Object.fromEntries(catalog.map(({ operation, summary }) => [operation, summary])),
    }
    const base: Record<string, string> = locale ? { locale } : {}
    const translations = messages
      ? (await readDimensionData(host, messages, commandText, { ...defaults }, [base])).filter(
          ({ context }) => !locale || Object.keys(context).length,
        )
      : []
    for (const translation of translations)
      for (const key of Object.keys(translation.data.summaries))
        if (!Object.hasOwn(defaults.summaries, key))
          throw new DocsError("DOCS_DATA_INVALID", "No CLI command matches " + key + ".", {
            source: translation.source,
          })
    return translations.some(({ context }) => canonicalJson(context) === canonicalJson(base))
      ? translations
      : [
          { context: base, data: defaults, provenance: undefined, review: undefined },
          ...translations,
        ]
  }
  return defineExtension({
    id: "presets/cli-reference/" + scope,
    version: "1",
    collections: [
      defineCollection({
        id: scope,
        scope,
        template,
        from: defineSource({
          async load(host) {
            const editions = await variants(host)
            const escape = (text: string) => text.replaceAll("|", "\\|")
            return {
              records: editions.map(({ context, data: translation, provenance, review }) => {
                const rows = catalog.map((entry) => {
                  const command = ["docs", entry.name, entry.arguments].filter(Boolean).join(" ")
                  const summary = translation.summaries[entry.operation] ?? entry.summary
                  return `| \`${escape(command)}\` | ${escape(summary)} |`
                })
                return {
                  id,
                  title: translation.title,
                  description: translation.description,
                  dimensions: context,
                  ...(provenance && { provenance }),
                  ...(review && {
                    derivationOverlay: {
                      source: review.source,
                      pending: review.pending.filter(([field]) => field !== "operations"),
                    },
                  }),
                  data: {
                    markdown: [
                      `| ${translation.command} | ${translation.purpose} |`,
                      "| --- | --- |",
                      ...rows,
                    ].join("\n"),
                  },
                }
              }),
            }
          },
        }),
      }),
      ...(operationIndex
        ? [
            defineCollection({
              id: scope + "/operations",
              scope,
              template: operationTemplate,
              from: defineSource({
                async load(host) {
                  const editions = await variants(host)
                  const defaults = new Set(
                    createMcpServer({ root: ".", allow: ["read"] })
                      .tools()
                      .map(({ name }) => name),
                  )
                  const readable = new Set(
                    createMcpServer({ root: ".", advanced: true, allow: ["read"] })
                      .tools()
                      .map(({ name }) => name),
                  )
                  return {
                    records: editions.map(({ context, data, provenance, review }) => {
                      const labels = { ...operationText, ...data.operations }
                      const rows = operations.map((operation) => {
                        const name = toolName(operation.id)
                        const profile = defaults.has(name)
                          ? labels.default
                          : readable.has(name)
                            ? labels.advanced
                            : labels.writable
                        const writes = operation.changes.map((path) => "`" + path + "`").join(", ")
                        return [
                          "`" + operation.id + "`",
                          "`" + name + "`",
                          profile,
                          writes || labels.none,
                        ]
                      })
                      return {
                        id: "operations",
                        title: labels.title,
                        description: labels.description,
                        dimensions: context,
                        ...(provenance && { provenance }),
                        ...(review && {
                          derivationOverlay: {
                            source: review.source,
                            pending: review.pending.filter(([field]) => field === "operations"),
                          },
                        }),
                        data: {
                          markdown: [
                            labels.usage,
                            "",
                            labels.profiles,
                            "",
                            ...[
                              [labels.operation, labels.tool, labels.profile, labels.writes],
                              ["---", "---", "---", "---"],
                              ...rows,
                            ].map((row) => "| " + row.join(" | ") + " |"),
                          ].join("\n"),
                        },
                      }
                    }),
                  }
                },
              }),
            }),
          ]
        : []),
    ],
  })
}
