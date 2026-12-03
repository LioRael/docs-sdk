#!/usr/bin/env node
import { createRequire } from "node:module"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

const requireFromProject = createRequire(resolve("package.json"))
let command: string
try {
  command = requireFromProject.resolve("@docs-sdk-dev/cli/command")
} catch (error) {
  if (!(error instanceof Error && "code" in error && error.code === "MODULE_NOT_FOUND")) throw error
  console.error("Install @docs-sdk-dev/cli and run docs " + process.argv.slice(2).join(" "))
  process.exit(1)
}
await import(pathToFileURL(command).href)
