#!/usr/bin/env node
import { readFile, realpath } from "node:fs/promises"
import { resolve } from "node:path"
import { DocsError, type Manifest } from "@docs-sdk-dev/core"
import { createReader, createSemanticLoader } from "@docs-sdk-dev/core/reader"
import { capture, loadProject, project } from "./project.js"
import { apply, inspect, plan } from "./templates.js"
import { impact } from "./impact.js"
import { check } from "./check.js"
import { publish } from "./web.js"

const root = process.cwd()
const [command, ...args] = process.argv.slice(2)
async function published() {
  const directory = await realpath(resolve(root, "dist/site"))
  const manifest = JSON.parse(await readFile(resolve(directory, "manifest.json"), "utf8")) as Manifest
  return { directory, manifest }
}
async function semantic() {
  const { directory, manifest } = await published()
  if (manifest.semantic?.schemaVersion !== 2)
    throw new DocsError("DOCS_SEMANTIC_MISSING", "This build has no sharded semantic index. Rebuild with this version.")
  return createSemanticLoader(manifest.semantic, file => readFile(resolve(directory, file), "utf8"))
}
async function main() {
  switch (command) {
    case "build": {
      const snapshot = await capture(root)
      const definition = await loadProject(root, snapshot)
      return publish(root, snapshot, await project(snapshot, definition).compile(), { contracts: definition.contracts })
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
      const { directory, manifest } = await published()
      return createReader(manifest, file => readFile(resolve(directory, file), "utf8"))
        .read(JSON.parse(args[0] ?? "null"), args[1])
    }
    case "entity": {
      const reader = await semantic()
      const id = args[0] ?? ""
      const context = JSON.parse(args[1] ?? "{}")
      const entity = await reader.entity(id)
      if (!entity) return { status: "not-found", id }
      return { id, type: entity.type, resolution: await reader.resolve(id, context),
        relations: { out: await reader.relations(id, { context }), in: await reader.relations(id, { direction: "in", context }) } }
    }
    case "trace": {
      const reader = await semantic()
      const result = await reader.trace(args[0] ?? "", JSON.parse(args[1] ?? "{}"))
      return { id: args[0] ?? "", ...result, shardsRead: reader.loaded().length }
    }
    case "impact": return impact(root)
    case "check": return check(root, { changed: args.includes("--changed") })
    default: throw new Error("Usage: docs <build|validate|inspect|plan|apply|read|entity|trace|impact|check [--changed]>")
  }
}
try {
  const result = await main()
  if (result && "status" in result && ["invalid", "incomplete", "fail"].includes(String(result.status))) process.exitCode = 1
  console.log(JSON.stringify(result, null, 2))
} catch (error) {
  console.error(JSON.stringify({ diagnostics: [error instanceof DocsError ? error.diagnostic()
    : { code: "DOCS_COMMAND_FAILED", severity: "error", message: String(error) }] }))
  process.exitCode = 1
}
