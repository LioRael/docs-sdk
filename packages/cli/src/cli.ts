#!/usr/bin/env node
import { resolve } from "node:path"
import { describeOperations, type OperationEffect, type OperationRequest } from "@docs-sdk-dev/core"
import { execute, operations } from "./operations.js"
import { serveMcp } from "./mcp.js"
import { agentGuide } from "./guide.js"
import { impactMarkdown } from "./impact.js"

// `--root <dir>` names the project when the caller cannot set the working directory, as many MCP clients cannot.
const argv = process.argv.slice(2)
const rootFlag = argv.indexOf("--root")
const root = resolve(rootFlag === -1 ? process.cwd() : argv[rootFlag + 1] ?? ".")
const [command, ...args] = rootFlag === -1 ? argv : argv.filter((_, index) => index !== rootFlag && index !== rootFlag + 1)
const json = (value: string | undefined, fallback: unknown) => value === undefined ? fallback : JSON.parse(value)
const usage = "Usage: docs <build|validate|inspect|plan|apply|read <identity-json> [section] [heading]|entity|trace|impact [--files] [--against <dist-dir>] [--format markdown]|check [--changed]|search <query> [context-json]|eval [dataset]|migrate fumadocs [source] [--scope s] [--write <new-folder>]|guide|operations|op <id> [input-json] [--allow read|read,write]|mcp [--allow read|read,write]> [--root <dir>]"

/** The original commands, each a thin spelling of one operation request. */
function legacy(): OperationRequest | null {
  switch (command) {
    case "build": return { operation: "docs.build" }
    case "validate": return { operation: "docs.validate" }
    case "inspect": return { operation: "template.inspect", input: { binding: args[0] ?? "" } }
    case "plan": return { operation: "template.plan", input: json(args[0], null) }
    case "apply": return { operation: "template.apply", input: { planId: args[0] ?? "" } }
    case "read": return { operation: "docs.read", input: { identity: json(args[0], null), ...(args[1] ? { section: args[1] } : {}),
      ...(args[2] ? { heading: args[2] } : {}) } }
    case "entity": return { operation: "semantic.entity", input: { id: args[0] ?? "", context: json(args[1], {}) } }
    case "trace": return { operation: "semantic.trace", input: { id: args[0] ?? "", context: json(args[1], {}) } }
    case "impact": {
      const against = args.indexOf("--against")
      return { operation: "docs.impact", input: { ...args.includes("--files") ? { mode: "files" } : {},
        ...against === -1 ? {} : { against: args[against + 1] ?? "" } } }
    }
    case "check": return { operation: "contracts.check", input: args.includes("--changed") ? { changed: true } : {} }
    case "search": return { operation: "docs.search", input: { query: args[0] ?? "", ...(args[1] ? { context: json(args[1], {}) } : {}) } }
    case "migrate": {
      const flag = (name: string) => args.indexOf(name)
      const scope = flag("--scope")
      const write = flag("--write")
      const flags = new Set([scope, write].filter(index => index !== -1).flatMap(index => [index, index + 1]))
      const positional = args.filter((_, index) => !flags.has(index))
      const input = { from: positional[0] ?? "", ...(positional[1] ? { source: positional[1] } : {}),
        ...(scope === -1 ? {} : { scope: args[scope + 1] ?? "" }) }
      return write === -1 ? { operation: "docs.migrate", input }
        : { operation: "docs.migrate.apply", input: { ...input, target: args[write + 1] ?? "" } }
    }
    case "eval": return { operation: "docs.eval", input: args[0] ? { dataset: args[0] } : {} }
    default: return null
  }
}
const failed = (result: unknown) => !!result && typeof result === "object" && "status" in result
  && ["invalid", "incomplete", "fail"].includes(String(result.status))

try {
  if (command === "guide") process.stdout.write(agentGuide())
  else if (command === "mcp") {
    // Read-only unless the caller opts in: an agent should not get write tools by default.
    const allowFlag = args.indexOf("--allow")
    await serveMcp({ root, allow: (allowFlag === -1 ? "read" : args[allowFlag + 1] ?? "").split(",") as OperationEffect[] })
  } else if (command === "operations") console.log(JSON.stringify(describeOperations(operations), null, 2))
  else if (command === "op") {
    const allowFlag = args.indexOf("--allow")
    const allow = (allowFlag === -1 ? "read,write" : args[allowFlag + 1] ?? "").split(",") as OperationEffect[]
    const positional = args.filter((_, index) => allowFlag === -1 || (index !== allowFlag && index !== allowFlag + 1))
    const response = await execute(root, { operation: positional[0] ?? "", input: json(positional[1], {}) }, allow)
    if (response.status !== "ok" || failed(response.result)) process.exitCode = 1
    console.log(JSON.stringify(response, null, 2))
  } else {
    const request = legacy()
    if (!request) throw new Error(usage)
    const response = await execute(root, request)
    if (response.status !== "ok") {
      console.error(JSON.stringify({ diagnostics: response.diagnostics }))
      process.exitCode = 1
    } else {
      if (failed(response.result)) process.exitCode = 1
      if (command === "impact" && args.includes("--format") && args[args.indexOf("--format") + 1] === "markdown")
        process.stdout.write(impactMarkdown(response.result as Parameters<typeof impactMarkdown>[0]))
      else console.log(JSON.stringify(response.result, null, 2))
    }
  }
} catch (error) {
  console.error(JSON.stringify({ diagnostics: [{ code: "DOCS_COMMAND_FAILED", severity: "error", message: String(error) }] }))
  process.exitCode = 1
}
