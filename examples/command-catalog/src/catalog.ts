import { inlineSource } from "@docs-sdk-dev/core/sources"
import { defineSource } from "@docs-sdk-dev/core/sources"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { DocsError, inlineCode, type EntityInput } from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"

type JsonObject = Record<string, unknown>
interface Argument {
  name: string
  help: string
  positional: boolean
  kind: "text" | "flag" | "list"
}
interface Command {
  path: string[]
  workflow: string
  about: string
  provider: string
  arguments: Argument[]
  provider_version: string | null
  cli_input_schema: JsonObject
  contract: JsonObject | null
}
const word = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i
function object(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
function argument(value: unknown): value is Argument {
  return (
    object(value) &&
    typeof value.name === "string" &&
    word.test(value.name) &&
    typeof value.help === "string" &&
    typeof value.positional === "boolean" &&
    (value.kind === "text" || value.kind === "flag" || value.kind === "list")
  )
}
function command(value: unknown): value is Command {
  return (
    object(value) &&
    Array.isArray(value.path) &&
    value.path.length > 0 &&
    value.path.every((part: unknown) => typeof part === "string" && word.test(part)) &&
    typeof value.workflow === "string" &&
    typeof value.about === "string" &&
    typeof value.provider === "string" &&
    Array.isArray(value.arguments) &&
    value.arguments.every(argument) &&
    (typeof value.provider_version === "string" || value.provider_version === null) &&
    object(value.cli_input_schema) &&
    (object(value.contract) || value.contract === null)
  )
}
function parseCatalog(text: string, source: string) {
  let input: unknown
  try {
    input = JSON.parse(text)
  } catch {
    throw new DocsError("DOCS_COMMAND_CATALOG", "Invalid command catalog JSON.", { source })
  }
  if (
    !object(input) ||
    input.type !== "command_catalog" ||
    input.schema_version !== 1 ||
    !Array.isArray(input.commands)
  )
    throw new DocsError("DOCS_COMMAND_CATALOG", "Expected a schema-version-1 command catalog.", {
      source,
    })
  const seen = new Set<string>()
  return input.commands.map((value: unknown, index) => {
    const symbol = `/commands/${index}`
    if (!command(value))
      throw new DocsError("DOCS_COMMAND_CATALOG", `${symbol}: Invalid command entry.`, { source })
    const path = value.path.join("/")
    if (seen.has(path))
      throw new DocsError("DOCS_COMMAND_CATALOG", `${symbol}: Duplicate command ${path}.`, {
        source,
      })
    seen.add(path)
    return { data: value, symbol }
  })
}

function plain(text: string) {
  return text.replace(/\s+/g, " ").replace(/[\\`*_\[\]<>&~]/g, "\\$&")
}
function json(value: JsonObject) {
  return ["```json", JSON.stringify(value, null, 2), "```"].join("\n")
}
function documentId(path: string[]) {
  const name = path.join(".")
  if (/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(name) && !name.startsWith("alias.")) return name
  return (
    "alias." +
    Array.from(new TextEncoder().encode(name), (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    )
  )
}

export function commandCatalog({
  executable,
  scope,
  source,
}: {
  executable: string
  scope: string
  source: string
}) {
  const prefix = `command:${scope}/`
  const provider = defineSource({
    sourceId: scope,
    implementationRevision: JSON.stringify([1, scope, source]),
    inputs: [source],
    cache: { version: "1", inputs: "context" },
    async load({ read }) {
      const file = await read(source)
      return {
        facts: parseCatalog(file.text, source).map(({ data, symbol }) => ({
          id: prefix + data.path.join("/"),
          type: "command",
          data,
          provenance: [{ source, symbol, revision: file.revision, git: file.git }],
        })),
      }
    },
  })

  const template = defineTemplate<{ entity: string; command: Command }>({
    id: scope,
    source,
    sections: [
      {
        id: "overview",
        title: "Command",
        build({ data: { entity, command } }) {
          const version =
            command.provider_version === null ? "" : " " + inlineCode(command.provider_version)
          return {
            source,
            derivedFrom: [entity],
            markdown: [
              plain(command.about),
              `Provider ${inlineCode(command.provider)}${version}. Workflow ${inlineCode(command.workflow)}.`,
            ].join("\n\n"),
          }
        },
      },
      {
        id: "arguments",
        title: "CLI arguments",
        build({ data: { entity, command } }) {
          const details = command.arguments
            .map(
              (argument) =>
                `- ${inlineCode(argument.positional ? argument.name : "--" + argument.name)} (${argument.kind}). ${plain(argument.help)}`,
            )
            .join("\n")
          return {
            source,
            derivedFrom: [entity],
            markdown: [
              details || "The alias declares no CLI arguments.",
              json(command.cli_input_schema),
            ].join("\n\n"),
          }
        },
      },
      {
        id: "contract",
        title: "Workflow contract",
        build({ data: { entity, command } }) {
          return {
            source,
            derivedFrom: [entity],
            markdown:
              command.contract === null
                ? "The provider did not declare a workflow contract."
                : json(command.contract),
          }
        },
      },
    ],
  })

  function reference() {
    return defineCollection({
      id: scope,
      scope,
      template,
      from: inlineSource(async ({ readSource }) => {
        const { facts = [] } = await readSource!(provider)
        return facts.flatMap((entity) => {
          if (!entity.id.startsWith(prefix) || !command(entity.data)) return []
          const data = entity.data
          return [
            {
              id: documentId(data.path),
              title: [executable, ...data.path].join(" "),
              description: data.about,
              source,
              data: { entity: entity.id, command: data },
            },
          ]
        })
      }),
    })
  }

  return { source: provider, reference }
}
