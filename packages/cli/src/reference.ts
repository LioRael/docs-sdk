import { defineCollection, defineTemplate, markdown } from "@docs-sdk-dev/core/authoring"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { commands, utilityCommands } from "./commands.js"
import { operations } from "./operations.js"

const source = "@docs-sdk-dev/cli"
const template = defineTemplate<{ markdown: string }>({
  id: "command-table",
  source,
  revision: "cli-reference-v1",
  sections: { commands: ({ data }) => markdown(data.markdown) },
})

/** Generate a command catalog from the installed CLI's command and operation registries. */
export function cliReference({
  scope = "cli",
  id = "commands",
  title = "Command catalog",
}: {
  scope?: string
  id?: string
  title?: string
} = {}) {
  return defineExtension({
    id: "presets/cli-reference/" + scope,
    version: "1",
    collections: [
      defineCollection({
        id: scope,
        scope,
        template,
        load() {
          const summaries = new Map(
            operations.map((operation) => [operation.id, operation.summary]),
          )
          const catalog = [
            ...utilityCommands,
            ...commands.map((command) => ({
              ...command,
              summary: summaries.get(command.operation)!,
            })),
          ]
          const escape = (text: string) => text.replaceAll("|", "\\|")
          const rows = catalog.map((entry) => {
            const command = ["docs", entry.name, entry.arguments].filter(Boolean).join(" ")
            return `| \`${escape(command)}\` | ${escape(entry.summary)} |`
          })
          return [
            {
              id,
              title,
              description: "Look up CLI commands, accepted arguments and their purpose.",
              data: { markdown: ["| Command | Purpose |", "| --- | --- |", ...rows].join("\n") },
            },
          ]
        },
      }),
    ],
  })
}
