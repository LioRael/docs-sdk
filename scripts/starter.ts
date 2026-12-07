import { execFileSync } from "node:child_process"
import { cp, mkdir, readdir, writeFile } from "node:fs/promises"
import { basename, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import manifest from "../package.json" with { type: "json" }
import tsconfig from "../tsconfig.json" with { type: "json" }

const source = fileURLToPath(new URL("../", import.meta.url))

async function createStarter(target: string) {
  await mkdir(target, { recursive: true })
  if ((await readdir(target)).length) throw new Error("Starter destination must be empty.")

  const project = {
    ...manifest,
    workspaces: ["packages/*"],
    scripts: {
      "build:packages": manifest.scripts["build:packages"],
      "build:package-artifacts": manifest.scripts["build:package-artifacts"],
      "build:types": manifest.scripts["build:types"],
      "watch:packages": manifest.scripts["watch:packages"],
      docs: manifest.scripts.docs,
      build: "bun --silent run docs build",
      dev: "bun run docs dev",
      check: manifest.scripts.check,
    },
  }
  await writeFile(resolve(target, "package.json"), JSON.stringify(project, null, 2) + "\n", {
    flag: "wx",
  })

  await writeFile(
    resolve(target, "tsconfig.json"),
    JSON.stringify({ ...tsconfig, include: ["content", "site", "docs.config.ts"] }, null, 2) + "\n",
  )
  await cp(resolve(source, "starter/docs.config.ts"), resolve(target, "docs.config.ts"))
  await cp(resolve(source, "starter/content"), resolve(target, "content"), {
    recursive: true,
    force: false,
    errorOnExist: true,
  })
  for (const file of [
    ".gitignore",
    "LICENSE",
    "bun.lock",
    "bunfig.toml",
    "tsconfig.package.json",
    "tsconfig.packages.json",
    "tsdown.config.ts",
    "scripts/build-workbench.mjs",
    "packages",
    "site",
    "content/templates/components.json",
  ]) {
    const directory =
      file === "site" || file.startsWith("content/") ? resolve(source, "apps/playground") : source
    await cp(resolve(directory, file), resolve(target, file), {
      recursive: true,
      force: false,
      errorOnExist: true,
      filter: (path) => !["dist", "node_modules"].includes(basename(path)),
    })
  }
  await cp(resolve(source, "starter/README.md"), resolve(target, "README.md"), {
    force: false,
    errorOnExist: true,
  })
  // Agents working in the new project find the documentation of the installed version from here.
  await cp(resolve(source, "starter/AGENTS.md"), resolve(target, "AGENTS.md"), {
    force: false,
    errorOnExist: true,
  })
  // Prune workspace entries for examples and the two apps from the pinned root lock.
  execFileSync("bun", ["install", "--lockfile-only", "--ignore-scripts"], {
    cwd: target,
    stdio: "pipe",
  })
  console.log(JSON.stringify({ directory: target }))
}

try {
  const [target, ...extra] = process.argv.slice(2)
  if (!target || extra.length) throw new Error("Usage: bun run starter <directory>")
  await createStarter(resolve(target))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
