#!/usr/bin/env node
import { readFile, realpath } from "node:fs/promises"
import { resolve } from "node:path"
import { DocsError, type Manifest } from "@docs-sdk-dev/core"
import { createReader } from "@docs-sdk-dev/core/reader"
import { capture, loadProject, project } from "./project.js"
import { apply, inspect, plan } from "./templates.js"
import { publish } from "./web.js"

const root = process.cwd()
const [command, ...args] = process.argv.slice(2)
async function main() {
  switch (command) {
    case "build": {
      const snapshot = await capture(root)
      return publish(root, snapshot, await project(snapshot, await loadProject(root, snapshot)).compile())
    }
    case "validate": {
      const snapshot = await capture(root)
      const documents = await project(snapshot, await loadProject(root, snapshot)).compile()
      return { valid: true, documents: documents.length }
    }
    case "inspect": return inspect(root, args[0] ?? "")
    case "plan": return plan(root, JSON.parse(args[0] ?? "null"))
    case "apply": return apply(root, args[0] ?? "")
    case "read": {
      const directory = await realpath(resolve(root, "dist/site"))
      const manifest = JSON.parse(await readFile(resolve(directory, "manifest.json"), "utf8")) as Manifest
      return createReader(manifest, file => readFile(resolve(directory, file), "utf8"))
        .read(JSON.parse(args[0] ?? "null"), args[1])
    }
    default: throw new Error("Usage: docs <build|validate|inspect|plan|apply|read>")
  }
}
try {
  const result = await main()
  if (result && "status" in result && ["invalid", "incomplete"].includes(result.status)) process.exitCode = 1
  console.log(JSON.stringify(result, null, 2))
} catch (error) {
  console.error(JSON.stringify({ diagnostics: [error instanceof DocsError ? error.diagnostic()
    : { code: "DOCS_COMMAND_FAILED", severity: "error", message: String(error) }] }))
  process.exitCode = 1
}
