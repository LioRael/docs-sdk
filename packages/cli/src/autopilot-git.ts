import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { realpath } from "node:fs/promises"
import { relative, resolve } from "node:path"
import { canonicalJson, isSourceAssetPath } from "@docs-sdk-dev/core"
import { record } from "@docs-sdk-dev/reader/content-schema"
import { currentRefactorBytes, declarationFacts } from "@docs-sdk-dev/node/internal/authoring"
import { digest } from "@docs-sdk-dev/node/internal/project"
import { localPath } from "./project-context.js"
import { invalid, type AutopilotConfig } from "./autopilot-config.js"

import type {
  AutopilotCodeChange as CodeChange,
  AutopilotComparison as Comparison,
} from "@docs-sdk-dev/node/internal/authoring"
export type { CodeChange, Comparison }

const run = promisify(execFile)
const excluded =
  /(^|\/)(?:node_modules|dist|__tests__|tests|fixtures|coverage|build|\.git|\.docs-sdk)(\/|$)|\.(test|spec)\.[cm]?[jt]sx?$/
const supported = /(^|\/)package\.json$|\.[cm]?[jt]sx?$|(?:openapi|swagger)\.json$/i

export function facts(file: string, source: string) {
  const result = new Map<
    string,
    { kind: CodeChange["kind"]; name: string; line: number; value: string }
  >()
  function add(kind: CodeChange["kind"], name: string, line: number, value: string) {
    result.set(kind + ":" + name, { kind, name, line, value })
  }
  if (!source) return result
  if (!file.endsWith(".json")) {
    for (const [name, { value, line }] of declarationFacts(file, source))
      add("declaration", name, line, value)
    return result
  }
  const data: unknown = JSON.parse(source)
  if (!record(data)) return result
  function location(key: string) {
    const offset = source.indexOf(JSON.stringify(key))
    return offset < 0 ? 1 : source.slice(0, offset).split("\n").length
  }
  if (file.endsWith("package.json")) {
    if (
      typeof data.name === "string" &&
      data.private !== true &&
      /^(?:@[\w.-]+\/)?[\w.-]+$/.test(data.name) &&
      typeof data.version === "string" &&
      /^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/.test(data.version)
    )
      add("version", data.name, location("version"), data.version)
    if (record(data.engines) && typeof data.engines.node === "string")
      add(
        "engine",
        typeof data.name === "string" ? data.name : "node",
        location("node"),
        data.engines.node,
      )
  } else if (record(data.paths)) {
    for (const [route, item] of Object.entries(data.paths)) {
      if (!record(item)) continue
      for (const [method, operation] of Object.entries(item))
        if (/^(get|put|post|delete|options|head|patch|trace)$/.test(method) && record(operation))
          add(
            "endpoint",
            method.toUpperCase() + " " + route,
            location(route),
            canonicalJson([item.parameters ?? null, operation]),
          )
    }
  }
  return result
}

export async function codeRoot(root: string, repository: string, config: AutopilotConfig) {
  if (
    repository !== "." &&
    !isSourceAssetPath(repository) &&
    !config.repositories?.includes(repository)
  )
    invalid("List external code directories in repositories before using --code.")
  const baseDirectory = await realpath(root)
  const cwd = config.repositories?.includes(repository)
    ? await realpath(resolve(root, repository))
    : await localPath(baseDirectory, repository)
  return { cwd, relativePath: relative(baseDirectory, cwd) || "." }
}

/** Diff tracked content without checking out or importing the historical tree. */
export async function compareCode(
  root: string,
  repository: string,
  since: string | undefined,
  config: AutopilotConfig,
  signal?: AbortSignal,
) {
  const { cwd, relativePath } = await codeRoot(root, repository, config)
  const git = async (...args: string[]) =>
    (
      await run("git", ["--no-replace-objects", ...args], {
        cwd,
        maxBuffer: 16 * 1024 * 1024,
        signal,
      })
    ).stdout
  const base =
    since === undefined
      ? ""
      : (await git("rev-parse", "--verify", "--end-of-options", since + "^{commit}")).trim()
  if (since !== undefined && !/^[0-9a-f]{40,64}$/.test(base))
    invalid("Use a single Git revision with --since.")
  const prefix = (await git("rev-parse", "--show-prefix")).trimEnd()
  const paths = (
    base
      ? await git(
          "diff",
          "--relative",
          "--no-ext-diff",
          "--no-textconv",
          "--no-renames",
          "--name-only",
          "-z",
          base,
          "--",
          ".",
        )
      : await git("ls-files", "-z", "--", ".")
  ).split("\0")
  const files = [
    ...new Set(paths.filter((file) => file && supported.test(file) && !excluded.test(file))),
  ]
  if (files.length > 500)
    invalid("More than 500 code inputs changed. Narrow --code or use a newer base.")
  const revisions: string[][] = []
  const changes: CodeChange[] = []
  for (const file of files) {
    signal?.throwIfAborted()
    if (!isSourceAssetPath(file)) invalid("Unsupported Git path.", file)
    const current = await currentRefactorBytes(cwd, file, "authoring")
    const entry = base && (await git("--literal-pathspecs", "ls-tree", "-z", base, "--", file))
    if (entry && !/^100(644|755) blob /.test(entry)) invalid("Expected a regular Git file.", file)
    const prior = entry ? await git("cat-file", "blob", base + ":" + prefix + file) : ""
    revisions.push([file, current === null ? "deleted" : digest(current)])
    const before = facts(file, prior)
    const after = facts(file, current ?? "")
    for (const key of new Set([...before.keys(), ...after.keys()])) {
      const old = before.get(key)
      const next = after.get(key)
      if (old?.value === next?.value) continue
      const { name, line, kind } = next ?? old!
      changes.push({
        repository: relativePath,
        file,
        name,
        line,
        kind,
        ...(old && { before: old.value.slice(0, 2048) }),
        ...(next && { after: next.value.slice(0, 2048) }),
      })
    }
  }
  const comparison: Comparison = {
    repository,
    base: base || "inventory",
    revision: digest(canonicalJson(revisions)),
    files,
  }
  return { comparison, changes }
}
