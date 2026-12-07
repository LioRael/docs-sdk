import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * create-docs-sdk: a new documentation project with its pages as files, the site and the agent setup, depending on
 * the Docs SDK packages of this release. It writes only into a new or empty folder.
 */
const own = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")) as {
  version: string
}
const template = fileURLToPath(new URL("../template/", import.meta.url))

const hosts = fileURLToPath(new URL("../hosts/", import.meta.url))
export type StarterFramework = "solid" | "react" | "next"
export type SiteRenderer = "solid" | "react"

export function starterArgs(args: readonly string[]) {
  const positionals: string[] = []
  let framework: StarterFramework | undefined
  let renderer: SiteRenderer | undefined
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    if (arg === "--framework" && !framework) {
      const choice = args[++i]
      if (choice !== "solid" && choice !== "react" && choice !== "next")
        throw new Error("Expected --framework solid, react or next.")
      framework = choice
    } else if (arg === "--renderer" && !renderer) {
      const choice = args[++i]
      if (choice !== "solid" && choice !== "react")
        throw new Error("Expected --renderer solid or react.")
      renderer = choice
    } else if (!arg.startsWith("-") && !positionals.length) positionals.push(arg)
    else
      throw new Error(
        "Expected one new or empty directory and an optional --framework or --renderer.",
      )
  }
  if (framework && renderer) throw new Error("Choose --framework or --renderer.")
  return { target: positionals[0], framework, ...(renderer && { renderer }) }
}

interface StarterOptions {
  name?: string
  version?: string
  framework?: StarterFramework
  renderer?: SiteRenderer
}

/** Create a project in `target`; returns the files written, relative to it. */
export async function createProject(target: string, options: StarterOptions = {}) {
  if (options.framework && options.renderer) throw new Error("Choose --framework or --renderer.")
  const directory = resolve(target)
  await mkdir(directory, { recursive: true })
  const existing = (await readdir(directory)).filter((name) => name !== ".git")
  if (existing.length) throw new Error(`${target} is not empty. Choose a new folder.`)
  const name =
    (options.name ?? basename(directory))
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^[-._]+/, "") || "docs"
  const staging = await mkdtemp(join(tmpdir(), "docs-sdk-starter-"))
  try {
    const written = await prepareStarter(staging, name, options)
    for (const entry of await readdir(staging))
      await cp(join(staging, entry), join(directory, entry), {
        recursive: true,
        force: false,
        errorOnExist: true,
      })
    return written
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

async function prepareStarter(directory: string, name: string, options: StarterOptions) {
  const version = options.version ?? own.version
  await cp(template, directory, { recursive: true })
  // npm never publishes a file named .gitignore, so the template carries it as gitignore.
  await rename(join(directory, "gitignore"), join(directory, ".gitignore"))
  if (options.framework && options.framework !== "solid") {
    const framework = options.framework
    await cp(join(hosts, framework), directory, { recursive: true })
    const packagePath = join(directory, "package.json")
    const manifest = JSON.parse(await readFile(packagePath, "utf8")) as {
      dependencies: Record<string, string>
      devDependencies: Record<string, string>
      scripts: Record<string, string>
    }
    manifest.dependencies = {
      "@docs-sdk-dev/cli": "{{version}}",
      "@docs-sdk-dev/core": "{{version}}",
      "@docs-sdk-dev/react": "{{version}}",
      "@docs-sdk-dev/reader": "{{version}}",
      ...(framework === "react" && { "@docs-sdk-dev/web": "{{version}}" }),
      react: "19.3.1",
      "react-dom": "19.3.1",
      ...(framework === "next"
        ? { "@docs-sdk-dev/next": "{{version}}", next: "16.4.6" }
        : { "@docs-sdk-dev/node": "{{version}}" }),
    }
    manifest.devDependencies = {
      "@types/node": "22.20.5",
      "@types/react": "19.3.3",
      "@types/react-dom": "19.3.0",
      typescript: "6.0.3",
      ...(framework === "react" && { esbuild: "0.28.2" }),
    }
    manifest.scripts = {
      "prepare-docs": framework === "next" ? "node prepare.mjs" : "docs prepare-web",
      check: "docs check",
      typecheck: "tsc --noEmit",
      dev: framework === "next" ? "node dev.mjs" : "node server.mjs --dev",
      build: "npm run prepare-docs && node build.mjs",
      start: framework === "next" ? "next start" : "node server.mjs",
    }
    await writeFile(packagePath, JSON.stringify(manifest, null, 2) + "\n")
    await writeFile(
      join(directory, "AGENTS.md"),
      "# Documentation\n\nEdit content under `content/`. Place views and templates beside the pages they serve. Use `@dimension=value/` folders for edition data. Run `npm run check` and `npm run build` to verify changes.\n\n<!-- docs-framework:start -->\nFollow the docs-framework Skill. Use the host's native adapter and preserve its routing, layout, rendering and server/client boundaries. Run the host checks and build.\n<!-- docs-framework:end -->\n\nInstall the official Skill with `npx skills@latest add LioRael/docs-sdk --skill docs-framework`.\n",
    )
    if (framework === "next") {
      const ignore = join(directory, ".gitignore")
      await writeFile(
        ignore,
        (await readFile(ignore, "utf8")) +
          ".next/\nnext-env.d.ts\n*.tsbuildinfo\n/app/(docs-sdk-native)/\n",
      )
    }
  }
  if (options.renderer === "react") {
    const packagePath = join(directory, "package.json")
    const manifest = JSON.parse(await readFile(packagePath, "utf8")) as {
      dependencies: Record<string, string>
      devDependencies: Record<string, string>
      scripts: Record<string, string>
    }
    delete manifest.dependencies["@docs-sdk-dev/solid"]
    delete manifest.dependencies["@solidjs/vite-plugin"]
    delete manifest.dependencies["@ui-sdk/solid"]
    delete manifest.dependencies["@solidjs/web"]
    delete manifest.dependencies["solid-js"]
    Object.assign(manifest.dependencies, {
      "@docs-sdk-dev/react": "{{version}}",
      react: "19.3.1",
      "react-dom": "19.3.1",
    })
    Object.assign(manifest.devDependencies, {
      "@types/react": "19.3.3",
      "@types/react-dom": "19.3.0",
    })
    await writeFile(packagePath, JSON.stringify(manifest, null, 2) + "\n")
    const tsconfig = join(directory, "tsconfig.json")
    const config = JSON.parse(await readFile(tsconfig, "utf8")) as {
      compilerOptions: { jsx: string; jsxImportSource?: string }
    }
    config.compilerOptions.jsx = "react-jsx"
    delete config.compilerOptions.jsxImportSource
    await writeFile(tsconfig, JSON.stringify(config, null, 2) + "\n")
    await writeFile(
      join(directory, "docs.config.ts"),
      'import { defineConfig } from "@docs-sdk-dev/site/config"\n\nexport default defineConfig({ site: { renderer: "react" } })\n',
    )
  }
  const written: string[] = []
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
  async function fill(folder: string) {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name)
      if (entry.isDirectory()) {
        await fill(path)
      } else {
        written.push(relative(directory, path))
        if (!entry.isFile()) continue
        const bytes = await readFile(path)
        let text: string
        try {
          text = decoder.decode(bytes)
        } catch {
          continue
        }
        const content = text.replaceAll("{{name}}", name).replaceAll("{{version}}", version)
        if (content !== text) await writeFile(path, content)
      }
    }
  }
  await fill(directory)
  return written.sort()
}
