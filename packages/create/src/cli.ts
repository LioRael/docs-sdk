#!/usr/bin/env node
import { createProject, starterArgs } from "./index.js"

try {
  const { target, framework, renderer, components } = starterArgs(process.argv.slice(2))
  if (!target)
    throw new Error(
      "Usage: create-docs-sdk <folder> [--components] [--framework solid|react|next | --renderer solid|react]",
    )
  await createProject(target, { framework, renderer, components })
  process.stdout.write(
    [
      `Created ${target}.`,
      "",
      "Next:",
      `  cd ${target}`,
      "  npm install        (or bun install, pnpm install)",
      framework && framework !== "solid"
        ? "  npm run dev        serves the documentation in the selected host"
        : "  npm run dev        serves the site and rebuilds on save",
      "",
      "Pages are the Markdown files in content/. AGENTS.md tells your agent where the docs are.",
      "",
    ].join("\n"),
  )
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
}
