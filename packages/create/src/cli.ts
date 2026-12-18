#!/usr/bin/env node
import { createInterface } from "node:readline/promises"
import { createProject, starterArgs, type StarterLanding } from "./index.js"

async function chooseLanding(): Promise<StarterLanding> {
  const reader = createInterface({ input: process.stdin, output: process.stdout })
  try {
    process.stdout.write(
      "Islands homepage\n  1  Mark    Centered logo and actions\n  2  Poster  Large editorial headline\n  3  Index   Chapter directory\n",
    )
    for (;;) {
      const choice = (await reader.question("Choose a layout [1]: ")).trim().toLowerCase()
      if (choice === "" || choice === "1" || choice === "mark") return "mark"
      if (choice === "2" || choice === "poster") return "poster"
      if (choice === "3" || choice === "index") return "index"
    }
  } finally {
    reader.close()
  }
}

try {
  const { target, framework, renderer, components, landing } = starterArgs(process.argv.slice(2))
  if (!target)
    throw new Error(
      "Usage: create-docs-sdk <folder> [--components] [--landing mark|poster|index] [--framework solid|react|next | --renderer solid|react]",
    )
  const prompt =
    (!framework || framework === "solid") &&
    process.stdin.isTTY &&
    process.stdout.isTTY &&
    !process.env.CI
  await createProject(target, {
    framework,
    renderer,
    components,
    landing: landing ?? (prompt ? await chooseLanding() : undefined),
  })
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
