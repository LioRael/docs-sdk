import { inlineSource } from "@docs-sdk-dev/core/sources"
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
  locale,
  localizations = {},
}: {
  scope?: string
  id?: string
  title?: string
  locale?: string
  localizations?: Readonly<
    Record<
      string,
      {
        title: string
        description: string
        command: string
        purpose: string
        summaries: Readonly<Record<string, string>>
      }
    >
  >
} = {}) {
  return defineExtension({
    id: "presets/cli-reference/" + scope,
    version: "1",
    collections: [
      defineCollection({
        id: scope,
        scope,
        template,
        from: inlineSource(() => {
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
          return [[locale, undefined] as const, ...Object.entries(localizations)].map(
            ([language, translation]) => {
              const rows = catalog.map((entry) => {
                const command = ["docs", entry.name, entry.arguments].filter(Boolean).join(" ")
                const summary = translation?.summaries[entry.summary] ?? entry.summary
                return `| \`${escape(command)}\` | ${escape(summary)} |`
              })
              return {
                id,
                title: translation?.title ?? title,
                description:
                  translation?.description ??
                  "Look up CLI commands, accepted arguments and their purpose.",
                ...(language && { dimensions: { locale: language } }),
                data: {
                  markdown: [
                    `| ${translation?.command ?? "Command"} | ${translation?.purpose ?? "Purpose"} |`,
                    "| --- | --- |",
                    ...rows,
                  ].join("\n"),
                },
              }
            },
          )
        }),
      }),
    ],
  })
}
