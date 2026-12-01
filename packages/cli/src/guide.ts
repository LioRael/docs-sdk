import { readFileSync } from "node:fs"
import type { JsonSchema, Operation } from "@docs-sdk-dev/core"
import { toolName } from "./mcp.js"
import { operations } from "./operations.js"

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }

function fields(schema: JsonSchema, prefix = ""): string[] {
  const required = new Set(schema.required ?? [])
  return Object.entries(schema.properties ?? {}).flatMap(([name, property]) => {
    const type = property.enum ? property.enum.map(value => JSON.stringify(value)).join(" | ")
      : Array.isArray(property.type) ? property.type.join(" | ") : property.type ?? "any"
    const line = `- \`${prefix}${name}\` (${type}${required.has(name) ? ", required" : ""})${property.description ? `: ${property.description}` : ""}`
    return [line, ...(property.type === "object" && property.properties ? fields(property, `${prefix}${name}.`) : [])]
  })
}

function reference(operation: Operation) {
  const input = fields(operation.input)
  return [
    `### ${operation.id} (MCP \`${toolName(operation.id)}\`)`, "",
    operation.summary, "",
    `Effect \`${operation.effect}\`; changes ${operation.changes.length ? operation.changes.map(state => `\`${state}\``).join(", ") : "nothing"}; `
      + `${operation.idempotent ? "safe to repeat" : "not safe to repeat"}; version ${operation.version}. Project code: ${operation.projectCode ?? "required"}.`, "",
    ...(operation.reads ? [`Reads: ${operation.reads.join(", ")}.`, ""] : []),
    ...(input.length ? ["Input:", "", ...input, ""] : ["Input: none.", ""]),
  ]
}

/**
 * The agent guide for this installed version, generated from the operation registry so it cannot describe tools
 * that do not exist. `packages/cli/llms.txt` is a copy that a test keeps identical.
 */
export function agentGuide(advanced = false) {
  return [
    `# Docs SDK agent guide (@docs-sdk-dev/cli ${version})`, "",
    "Use your editor or file tools to find and change Markdown under content/pages. Generated references belong to their cited source files.", "",
    "Use `docs context QUERY [context-json]` to find applicable published sections and source evidence.",
    "Use `docs check --changed` after an edit to check references, links and documentation contracts against the local publication. Run `docs build` to publish local output, or `docs dev` for live preview.", "",
    "For installed software, use `docs context --package <name> --export <name> --from <directory>` from the consumer project. Supply the directory of the actual consumer in a workspace.", "",
    "Run `docs mcp --root <project>` for Context and Check over stdio. Check runs trusted local project code. For data-only reads, launch with `--no-project-code`.", "",
    "For transactional edits, publication history and pinned reads, consult `docs guide --advanced`. Expose those operations with `docs mcp --advanced`. Write operations also require `--allow read,write`.", "",
    ...(advanced ? ["## Advanced operations", "", ...operations.flatMap(reference)] : []),
  ].join("\n").trimEnd() + "\n"
}
