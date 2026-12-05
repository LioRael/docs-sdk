import { defineSource, readDimensionData } from "@docs-sdk-dev/core/sources"
import { defineCollection, defineTemplate, markdown } from "@docs-sdk-dev/core/authoring"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { commands, utilityCommands } from "./commands.js"
import { operations } from "./operations.js"

import { fromJsonSchema } from "@docs-sdk-dev/core"

const source = "@docs-sdk-dev/cli"
const template = defineTemplate<{ markdown: string }>({
  id: "command-table",
  source,
  revision: "cli-reference-v1",
  sections: { commands: ({ data }) => markdown(data.markdown) },
})

interface CommandText {
  title: string
  description: string
  command: string
  purpose: string
  summaries: Readonly<Record<string, string>>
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
  },
})

/** Generate a command catalog from the installed CLI's command and operation registries. */
export function cliReference({
  scope = "cli",
  id = "commands",
  title = "Command catalog",
  locale,
  messages,
}: {
  scope?: string
  id?: string
  title?: string
  locale?: string
  messages?: string
} = {}) {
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
            const translations = messages
              ? await readDimensionData(host, messages, commandText)
              : []
            const base: Record<string, string> = locale ? { locale } : {}

            const summaries = new Map(
              operations.map((operation) => [operation.id, operation.summary]),
            )
            const catalog = [
              ...utilityCommands.map((command) => ({
                ...command,
                operation: "cli." + command.name,
              })),
              ...commands.map((command) => ({
                ...command,
                summary: summaries.get(command.operation)!,
              })),
            ]
            const escape = (text: string) => text.replaceAll("|", "\\|")
            const variants = [
              { context: base, data: undefined, source: undefined, revision: undefined },
              ...translations,
            ]
            return {
              records: variants.map(({ context, data: translation, source, revision }) => {
                const rows = catalog.map((entry) => {
                  const command = ["docs", entry.name, entry.arguments].filter(Boolean).join(" ")
                  const summary = translation?.summaries[entry.operation] ?? entry.summary
                  return `| \`${escape(command)}\` | ${escape(summary)} |`
                })
                return {
                  id,
                  title: translation?.title ?? title,
                  description:
                    translation?.description ??
                    "Look up CLI commands, accepted arguments and their purpose.",
                  dimensions: context,
                  ...(source && { provenance: [{ source, revision }] }),
                  data: {
                    markdown: [
                      `| ${translation?.command ?? "Command"} | ${translation?.purpose ?? "Purpose"} |`,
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
    ],
  })
}
