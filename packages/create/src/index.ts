import { parseArgs } from "node:util"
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
export type StarterFramework = "solid" | "react" | "next" | "one"
export type SiteRenderer = "solid" | "react"

export function starterArgs(args: readonly string[]): {
  target: string | undefined
  framework: StarterFramework | undefined
  renderer?: SiteRenderer
} {
  const { positionals, values, tokens } = parseArgs({
    args,
    options: { framework: { type: "string" }, renderer: { type: "string" } },
    allowPositionals: true,
    tokens: true,
  })
  const seen = new Set<string>()
  for (const token of tokens) {
    if (token.kind !== "option") continue
    if (seen.has(token.name)) throw new Error("Unexpected option " + token.rawName + ".")
    seen.add(token.name)
  }
  if (positionals.length > 1) throw new Error("Expected one new or empty directory.")
  const { framework, renderer } = values
  if (
    framework !== undefined &&
    framework !== "solid" &&
    framework !== "react" &&
    framework !== "next" &&
    framework !== "one"
  )
    throw new Error("Expected --framework solid, react, next or one.")
  if (renderer !== undefined && renderer !== "solid" && renderer !== "react")
    throw new Error("Expected --renderer solid or react.")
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
  if (options.framework === "one") await prepareOne(directory)
  else if (options.framework && options.framework !== "solid") {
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
      check: "docs check",
      typecheck: "tsc --noEmit",
      dev: framework === "next" ? "node dev.mjs" : "node server.mjs --dev",
      build: "node build.mjs",
      start: framework === "next" ? "next start" : "node server.mjs",
    }
    await writeFile(packagePath, JSON.stringify(manifest, null, 2) + "\n")
    await writeFile(
      join(directory, "AGENTS.md"),
      "# Documentation\n\nEdit content under `content/`. Place views and templates beside the pages they serve. Use `@dimension=value/` folders for edition data. Run `npm run check` and `npm run build` to verify changes.\n\n" +
        frameworkSkill,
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

const frameworkSkill =
  "<!-- docs-framework:start -->\nFollow the docs-framework Skill. Use the host's native adapter and preserve its routing, layout, rendering and server/client boundaries. Run the host checks and build.\n<!-- docs-framework:end -->\n\nInstall the official Skill with `npx skills@latest add LioRael/docs-sdk --skill docs-framework`. Use `product-docs` when writing or reviewing the product manual.\n"

/** One bundles React and its toolchain, so the project installs only Docs SDK packages. */
async function prepareOne(directory: string) {
  await cp(join(hosts, "one"), directory, { recursive: true })
  // npm never publishes a file named .npmrc, so the host carries it as npmrc.
  await rename(join(directory, "npmrc"), join(directory, ".npmrc"))
  const packagePath = join(directory, "package.json")
  const manifest = JSON.parse(await readFile(packagePath, "utf8")) as {
    dependencies: Record<string, string>
    devDependencies: Record<string, string>
    scripts: Record<string, string>
  }
  manifest.dependencies = {
    "@docs-sdk-dev/cli": "{{version}}",
    "@docs-sdk-dev/core": "{{version}}",
    "@docs-sdk-dev/node": "{{version}}",
    "@docs-sdk-dev/one": "{{version}}",
    "@docs-sdk-dev/react": "{{version}}",
    "@docs-sdk-dev/reader": "{{version}}",
    "@ui-sdk/core": "0.1.0-beta.24",
  }
  manifest.devDependencies = { "@types/node": "22.20.5" }
  manifest.scripts = {
    dev: "node dev.mjs",
    build: "node build.mjs",
    start: "one serve",
    check: "docs check && one check --target web",
    verify: "one verify",
  }
  await writeFile(packagePath, JSON.stringify(manifest, null, 2) + "\n")
  await writeFile(
    join(directory, "AGENTS.md"),
    "# Documentation\n\nEdit content under `content/`. Place views and templates beside the pages they serve. Use `@dimension=value/` folders for edition data.\n\nDocs SDK owns the documents, references, navigation, components and the publication. One owns routing, bundling, the server and the browser runtime. Run `npm run check` for both checks, `npm run build` to compile the publication and the One app, and `npm run verify` to audit the production build with One. One's own documentation is in `.one/docs/`, and `one mcp` serves it to an agent.\n\nOne provides React. Do not add `react` or `react-dom` to package.json. Pages are web-only, so browser code belongs in the route files and `lib/docs-page.tsx`, which `one check --target web` verifies.\n\n" +
      frameworkSkill,
  )
  const ignore = join(directory, ".gitignore")
  await writeFile(ignore, (await readFile(ignore, "utf8")) + "/routes/(docs-sdk-native)/\n")
}
