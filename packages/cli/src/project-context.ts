import { readFile, realpath, stat } from "node:fs/promises"
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { adaptProject, guidePackages, projectGuideURL } from "@docs-sdk-dev/core/adaptive"
import { docsSdkGuides } from "./project-guide.js"
import { DocsError } from "@docs-sdk-dev/core"
import { inferProjectContext, projectPreferences } from "@docs-sdk-dev/core/project-context"
import { findInstalledPackage } from "@docs-sdk-dev/reader/node"
import type { Host } from "./operations-contracts.js"

export async function localPath(root: string, path: string) {
  const target = await realpath(resolve(root, path))
  const local = relative(root, target)
  if (local === ".." || local.startsWith(".." + sep) || isAbsolute(local))
    throw new DocsError("DOCS_CONTEXT_DIRECTORY", "Choose a path inside the project.")
  return target
}

async function exists(base: string, file: string, directory = false) {
  try {
    const value = await stat(await localPath(base, file))
    return directory ? value.isDirectory() : value.isFile()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false
    throw error
  }
}

const locks = new Map([
  ["bun.lock", "bun"],
  ["bun.lockb", "bun"],
  ["package-lock.json", "npm"],
  ["pnpm-lock.yaml", "pnpm"],
  ["yarn.lock", "yarn"],
])
const versionPattern = /^\d+\.\d+\.\d+(?:[-+][.a-zA-Z0-9-]+)?$/

export async function inspectProjectContext(
  host: Host,
  from = ".",
  explicit?: Record<string, string>,
  packages?: readonly string[],
) {
  if (host.publication)
    throw new DocsError("DOCS_CONTEXT_REMOTE", "Project preferences require a local workspace.")
  const base = await realpath(host.root)
  const directory = await localPath(base, from)
  const file = await localPath(base, join(directory, "package.json"))
  const metadata = await stat(file)
  if (!metadata.isFile() || metadata.size > 2 ** 20)
    throw new Error("Expected a package.json of at most 1 MiB.")
  const manifest: unknown = JSON.parse(await readFile(file, "utf8"))
  const profile = inferProjectContext(manifest, packages)
  const { context, dependencies, warnings } = profile
  if (!context.packageManager) {
    for (let path = directory; ; path = dirname(path)) {
      const managers = new Set<string>()
      for (const [lock, manager] of locks)
        if (await exists(base, join(path, lock))) managers.add(manager)
      if (managers.size === 1) context.packageManager = [...managers][0]!
      if (managers.size > 1)
        warnings.push("Conflicting lockfiles. Select a package manager explicitly.")
      if (managers.size || path === base) break
    }
  }
  if (await exists(base, join(directory, "tsconfig.json"))) context.language = "typescript"
  if (context.integration === "next") {
    const layouts = new Set<string>()
    for (const dir of ["app", "src/app", "pages", "src/pages"])
      if (await exists(base, join(directory, dir), true))
        layouts.add(dir.endsWith("app") ? "app" : "pages")
    if (layouts.size === 1) context.router = [...layouts][0]!
    if (layouts.size > 1)
      warnings.push("App Router and Pages Router coexist. Choose a router for this page.")
  }
  const installed: Record<string, string> = {}
  for (const name of [...Object.keys(dependencies), ...(profile.unresolved ?? [])]) {
    const location = await findInstalledPackage(directory, name, { projectRoot: base })
    if (location && versionPattern.test(location.manifest.version))
      installed[name] = location.manifest.version
  }
  const selected = projectPreferences(context, explicit)
  return { ...profile, context: selected, installed }
}

export async function connectProject(
  host: Host,
  input: {
    from?: string
    context?: Record<string, string>
    url?: string
    guide?: string
    adapt?: boolean
  },
) {
  const guides = input.adapt
    ? docsSdkGuides(input.context?.locale === "zh-CN" ? "zh-CN" : "en")
    : undefined
  const profile = await inspectProjectContext(
    host,
    input.from,
    input.context,
    guides && guidePackages(guides),
  )
  const reading = guides && adaptProject(profile, guides)
  const targetURL =
    input.url ?? new URL(reading?.guide?.href ?? "/framework/hosts/", "https://docs-sdk.dev").href
  const url = new URL(projectGuideURL(targetURL, profile.context))
  const result = { ...profile, url: url.href, ...(reading && { reading }) }
  if (!input.guide) return result
  if (!/^[a-z0-9][a-z0-9-]*$/.test(input.guide))
    throw new Error("Use a lowercase guide name with letters, digits or dashes.")
  const root = await realpath(host.root)
  const directory = await localPath(root, input.from ?? ".")
  const path = "content/pages/guide/" + input.guide + ".md"
  if (await exists(root, join(directory, path)))
    throw new Error("Guide already exists. Choose a new guide name.")
  const { packageManager, framework, integration, router } = profile.context
  const manager =
    packageManager && ["bun", "npm", "pnpm", "yarn"].includes(packageManager)
      ? packageManager
      : "npm"
  const target = integration ?? framework
  const lines = [
    "# Run the project locally",
    "",
    ...(target
      ? [
          "Follow the [integration guide](" +
            url.href +
            ") for " +
            target +
            (router ? " (" + router + " router)" : "") +
            ".",
          "",
        ]
      : []),
    ...(reading?.guide?.description ? [reading.guide.description, ""] : []),
    ...(reading && reading.status !== "match"
      ? [
          "Check the project requirements before installing packages.",
          "",
          ...reading.checks
            .filter((check) => check.status !== "match")
            .map((check) => "- `" + check.package + "` requires `" + check.required + "`."),
        ]
      : [
          "Install the dependencies from the project directory.",
          "",
          "```sh",
          reading?.command ?? manager + " install",
          "```",
        ]),
  ]
  const diff = [
    "--- /dev/null",
    "+++ b/" + path,
    "@@ -0,0 +1," + lines.length + " @@",
    ...lines.map((line) => "+" + line),
    "",
  ].join("\n")
  return { ...result, path, diff }
}
