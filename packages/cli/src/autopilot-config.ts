import { lstat, mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import {
  DocsError,
  isSourceAssetPath,
  schema,
  validateSchema,
  type SchemaOutput,
} from "@docs-sdk-dev/core"
import { withSourceLock } from "@docs-sdk-dev/node/internal/authoring"
import { ignoredInput } from "@docs-sdk-dev/node/internal/project-inputs"
import { digest, type Snapshot } from "@docs-sdk-dev/node/internal/project"

export const configFile = "docs.autopilot.json"
const strings = schema.array(schema.string())
const configSchema = schema.object({
  schemaVersion: schema.literal(1),
  mode: schema.enum(["sdk", "markdown"]),
  include: strings,
  ignore: schema.optional(strings),
  repositories: schema.optional(strings),
  checks: schema.optional(schema.array(strings)),
  agent: schema.optional(
    schema.object({
      command: schema.optional(strings),
      model: schema.optional(schema.string()),
      instructions: schema.optional(schema.string()),
      seconds: schema.optional(schema.number()),
      maxBytes: schema.optional(schema.number()),
    }),
  ),
})

export type AutopilotConfig = SchemaOutput<typeof configSchema>

export function invalid(message: string, source = configFile): never {
  throw new DocsError("DOCS_OPERATION_INPUT", message, { source })
}

export function stale(message: string): never {
  throw new DocsError("DOCS_PLAN_STALE", message)
}

export async function optionalBytes(path: string) {
  const stat = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error
  })
  if (!stat) return null
  if (!stat.isFile()) invalid("Expected a regular file.", path)
  return readFile(path)
}

async function defaults(root: string): Promise<AutopilotConfig> {
  const entries = new Set(await readdir(root))
  const configured = (name: string) =>
    [...entries].some(
      (file) =>
        file.startsWith(name + ".config.") && /^[cm]?[jt]sx?$/.test(file.slice(name.length + 8)),
    )
  const sdk =
    configured("docs") ||
    entries.has("docs.inputs.json") ||
    (entries.has("content") && !["source", "next", "docusaurus", "astro"].some(configured))
  const include = sdk
    ? ["content"]
    : ["docs", "content", "README.md"].filter((file) => entries.has(file))
  return {
    schemaVersion: 1,
    mode: sdk ? "sdk" : "markdown",
    include: include.length ? include : ["."],
    ignore: [],
  }
}

export async function initializeAutopilot(root: string) {
  return withSourceLock(root, async () => {
    const file = join(root, configFile)
    if (await optionalBytes(file)) {
      const { config } = await readConfig(root)
      return { status: "already_current", file: configFile, config }
    }
    const config = await defaults(root)
    await writeFile(file, JSON.stringify(config, null, 2) + "\n", { flag: "wx" })
    return { status: "created", file: configFile, config }
  })
}

export async function readConfig(root: string) {
  const bytes = await optionalBytes(join(root, configFile))
  if (!bytes) return { config: await defaults(root), revision: null }
  const raw: unknown = JSON.parse(bytes.toString("utf8"))
  const errors = validateSchema(configSchema.jsonSchema, raw)
  if (errors.length) invalid(errors.map(({ path, message }) => path + " " + message).join("\n"))
  const config = raw as AutopilotConfig
  if (
    !config.include.length ||
    [...config.include, ...(config.ignore ?? [])].some(
      (path) => path !== "." && !isSourceAssetPath(path),
    )
  )
    invalid("Choose at least one project-relative Markdown file or directory. Use . for the root.")
  const { agent, checks, repositories } = config
  if (repositories?.some((path) => !path || path.includes("\0")))
    invalid("Expected repository paths.")
  for (const command of [...(checks ?? []), ...(agent?.command ? [agent.command] : [])]) {
    if (!command[0] || command.some((part) => part.includes("\0")))
      invalid("Supply commands as non-empty argument arrays.")
  }
  if (agent) {
    if (!!agent.command === !!agent.model) invalid("Select one agent command or model.")
    if (
      agent.seconds !== undefined &&
      (!Number.isInteger(agent.seconds) || agent.seconds < 1 || agent.seconds > 1800)
    )
      invalid("Choose an agent timeout of 1 to 1800 seconds.")
    if (
      agent.maxBytes !== undefined &&
      (!Number.isInteger(agent.maxBytes) ||
        agent.maxBytes < 1024 ||
        agent.maxBytes > 4 * 1024 * 1024)
    )
      invalid("Choose an agent input limit between 1 KiB and 4 MiB.")
  }
  return { config, revision: digest(bytes) }
}

export function editable(config: AutopilotConfig, file: string) {
  const matches = (prefix: string) =>
    prefix === "." || file === prefix || file.startsWith(prefix + "/")
  return (
    isSourceAssetPath(file) &&
    /\.mdx?$/i.test(file) &&
    !file.split("/").some((part) => part.startsWith(".") || ignoredInput(part)) &&
    !/(^|\/)(changelog|changes|license|agents|claude)\.mdx?$/i.test(file) &&
    config.include.some(matches) &&
    !config.ignore?.some(matches)
  )
}

export function pagesFor(snapshot: Snapshot, config: AutopilotConfig) {
  const pages = new Map<string, string>()
  for (const [file, entry] of snapshot.files) {
    if (entry.git || !editable(config, file)) continue
    if (digest(entry.text) !== entry.revision) invalid("Expected UTF-8 Markdown.", file)
    pages.set(file, entry.text)
  }
  return pages
}

/** Private run data must never follow a project symlink or enter the public output. */
export async function runDirectory(root: string, create = false) {
  let directory = root
  for (const name of [".docs-sdk", "autopilot"]) {
    directory = join(directory, name)
    if (create)
      await mkdir(directory, { mode: 0o700 }).catch((err: NodeJS.ErrnoException) => {
        if (err.code !== "EEXIST") throw err
      })
    const stat = await lstat(directory).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== "ENOENT") throw err
    })
    if (stat && !stat.isDirectory()) invalid("Expected a local run directory.", directory)
  }
  return directory
}
