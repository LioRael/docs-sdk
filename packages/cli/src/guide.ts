import { shortAgentGuide } from "./guide-summary.js"
import type { JsonSchema, Operation } from "@docs-sdk-dev/core"
import { toolName } from "./mcp.js"
import { commands } from "./commands.js"
import { operations } from "./operations.js"

function fields(schema: JsonSchema, prefix = ""): string[] {
  const required = new Set(schema.required ?? [])
  return Object.entries(schema.properties ?? {}).flatMap(([name, property]) => {
    const type = property.enum
      ? property.enum.map((value) => JSON.stringify(value)).join(" | ")
      : Array.isArray(property.type)
        ? property.type.join(" | ")
        : (property.type ?? "any")
    const line = `- \`${prefix}${name}\` (${type}${required.has(name) ? ", required" : ""})${property.description ? `: ${property.description}` : ""}`
    return [
      line,
      ...(property.type === "object" && property.properties
        ? fields(property, `${prefix}${name}.`)
        : []),
    ]
  })
}

function reference(operation: Operation, listFields = true) {
  const input = fields(operation.input)
  return [
    `### ${operation.id} (MCP \`${toolName(operation.id)}\`)`,
    "",
    operation.summary,
    "",
    `Effect \`${operation.effect}\`; changes ${operation.changes.length ? operation.changes.map((state) => `\`${state}\``).join(", ") : "nothing"}; ` +
      `${operation.idempotent ? "safe to repeat" : "not safe to repeat"}; version ${operation.version}. Project code: ${operation.projectCode ?? "required"}.`,
    "",
    ...(operation.reads ? [`Reads: ${operation.reads.join(", ")}.`, ""] : []),
    ...(listFields ? (input.length ? ["Input:", "", ...input, ""] : ["Input: none.", ""]) : []),
  ]
}

/**
 * The agent guide for this installed version, generated from the operation registry so it cannot describe tools
 * that do not exist.
 */
export function agentGuide(advanced = false) {
  const guide = shortAgentGuide()
  return advanced
    ? [
        guide,
        "## Advanced operations",
        "",
        ...operations.flatMap((operation) => reference(operation)),
      ]
        .join("\n")
        .trimEnd() + "\n"
    : guide
}

/** The exact operation contract, without dumping unrelated tools into model context. */
export function operationGuide(id: string) {
  const operation = operations.find((item) => item.id === id)
  if (!operation) throw new Error(`Unknown Docs SDK operation "${id}". Try docs guide --help.`)
  const aliases = commands.filter((command) => command.operation === id)
  return [
    ...reference(operation, false),
    ...aliases.map((command) => `CLI: docs ${command.name} ${command.arguments}`.trimEnd()),
    `Canonical: docs op ${operation.id} '<input-json>'`,
    "",
    "Exact JSON input schema:",
    "",
    "```json",
    JSON.stringify(operation.input),
    "```",
    "",
  ].join("\n")
}
