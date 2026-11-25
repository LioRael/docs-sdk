#!/usr/bin/env node
import { describeOperations, type OperationEffect, type OperationRequest } from "@docs-sdk-dev/core"
import { execute, operations } from "./operations.js"

const root = process.cwd()
const [command, ...args] = process.argv.slice(2)
const json = (value: string | undefined, fallback: unknown) => value === undefined ? fallback : JSON.parse(value)
const usage = "Usage: docs <build|validate|inspect|plan|apply|read|entity|trace|impact|check [--changed]|operations|op <id> [input-json] [--allow read|read,write]>"

/** The original commands, each a thin spelling of one operation request. */
function legacy(): OperationRequest | null {
  switch (command) {
    case "build": return { operation: "docs.build" }
    case "validate": return { operation: "docs.validate" }
    case "inspect": return { operation: "template.inspect", input: { binding: args[0] ?? "" } }
    case "plan": return { operation: "template.plan", input: json(args[0], null) }
    case "apply": return { operation: "template.apply", input: { planId: args[0] ?? "" } }
    case "read": return { operation: "docs.read", input: { identity: json(args[0], null), ...(args[1] ? { section: args[1] } : {}) } }
    case "entity": return { operation: "semantic.entity", input: { id: args[0] ?? "", context: json(args[1], {}) } }
    case "trace": return { operation: "semantic.trace", input: { id: args[0] ?? "", context: json(args[1], {}) } }
    case "impact": return { operation: "docs.impact" }
    case "check": return { operation: "contracts.check", input: args.includes("--changed") ? { changed: true } : {} }
    default: return null
  }
}
const failed = (result: unknown) => !!result && typeof result === "object" && "status" in result
  && ["invalid", "incomplete", "fail"].includes(String(result.status))

try {
  if (command === "operations") console.log(JSON.stringify(describeOperations(operations), null, 2))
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
      console.log(JSON.stringify(response.result, null, 2))
    }
  }
} catch (error) {
  console.error(JSON.stringify({ diagnostics: [{ code: "DOCS_COMMAND_FAILED", severity: "error", message: String(error) }] }))
  process.exitCode = 1
}
