import { lstat, readFile } from "node:fs/promises"
import { join } from "node:path"
import { DocsError } from "@docs-sdk-dev/core"
import { record } from "@docs-sdk-dev/reader/content-schema"
import { derivationLockFile } from "./derivation-lock.js"

export const inputConfig = "docs.inputs.json"
export const registryActivationHeader = "/* docs-sdk package activation "
export const nextNativeRouteGroup = "(docs-sdk-native)"
export const reservedInputs: ReadonlySet<string> = new Set([
  ".git",
  ".docs-sdk",
  ".next",
  ".one",
  "dist",
  "node_modules",
  "test-results",
  "playwright-report",
  nextNativeRouteGroup,
])
export const lockfiles = [
  "bun.lock",
  "bun.lockb",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
] as const
const standard = [
  "docs.config.ts",
  "value.ts",
  "value.json",
  "docs.access.ts",
  "content",
  "site",
  "public",
  "protected-assets",
  inputConfig,
  "docs.sources.json",
  derivationLockFile,
  "package.json",
  ...lockfiles,
]
export const ignoredInput = (name: string) => reservedInputs.has(name)
export const webEnvironmentInput = (path: string) =>
  /^\.env(?:\.production)?(?:\.local)?$/.test(path)

export async function snapshotSelection(root: string) {
  const path = join(root, inputConfig)
  const file = await lstat(path).catch((error) => {
    if (error.code === "ENOENT") return undefined
    throw error
  })
  if (!file) return undefined
  const invalid = () =>
    new DocsError(
      "DOCS_SNAPSHOT_INPUT",
      "Expected a version 1 include list of project-relative paths.",
      { source: inputConfig },
    )
  if (!file.isFile()) throw invalid()
  const bytes = await readFile(path)
  let value: unknown
  try {
    value = JSON.parse(bytes.toString("utf8"))
  } catch {
    throw invalid()
  }
  if (
    !record(value) ||
    value.schemaVersion !== 1 ||
    !Array.isArray(value.include) ||
    Object.keys(value).some((key) => !["schemaVersion", "include", "environment"].includes(key)) ||
    !value.include.every(
      (item: unknown): item is string =>
        typeof item === "string" &&
        !/[\\:*?\[\]\x00-\x1f]/.test(item) &&
        item
          .split("/")
          .every((part) => part && part !== "." && part !== ".." && !ignoredInput(part)),
    )
  )
    throw invalid()
  const environment: unknown = value.environment
  if (
    environment !== undefined &&
    (!Array.isArray(environment) ||
      new Set(environment).size !== environment.length ||
      !environment.every(
        (name: unknown): name is string =>
          typeof name === "string" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name),
      ))
  )
    throw new DocsError("DOCS_SNAPSHOT_INPUT", "Expected distinct environment variable names.", {
      source: inputConfig,
      field: "environment",
    })
  const roots = [...standard, ...value.include]
  return {
    bytes,
    environment,
    includes(path: string) {
      return (
        webEnvironmentInput(path) ||
        /^(?:[^/]+\.(?:git|http)-lock\.json|tsconfig[^/]*\.json)$/.test(path) ||
        roots.some(
          (root) => path === root || path.startsWith(root + "/") || root.startsWith(path + "/"),
        )
      )
    },
  }
}
