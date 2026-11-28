#!/usr/bin/env node
import { createProject } from "./index.js"

const [target, ...extra] = process.argv.slice(2)
try {
  if (!target || target.startsWith("-") || extra.length) throw new Error("Usage: create-docs-sdk <folder>")
  await createProject(target)
  process.stdout.write([`Created ${target}.`, "", "Next:", `  cd ${target}`, "  npm install        (or bun install, pnpm install)",
    "  npx docs-site dev       serves the site and rebuilds on save", "",
    "Pages are the Markdown files in content/pages. AGENTS.md tells your agent where the docs are.", ""].join("\n"))
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
}
