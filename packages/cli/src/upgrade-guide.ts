import { realpath } from "node:fs/promises"
import { relative } from "node:path"
import { DocsError, type Provenance } from "@docs-sdk-dev/core"
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"
import type { UpgradeInspection } from "@docs-sdk-dev/linker/upgrade"
import { localPath } from "./project-context.js"

export interface UpgradeInput {
  package: string
  before: string
  after: string
  beforePin?: string
  afterPin?: string
  migration?: string
  context?: Record<string, string>
  files?: string[]
  examples?: string[]
}

export async function upgradeGuide(root: string, input: UpgradeInput) {
  const projectRoot = await realpath(root)
  const software = input.package
  async function snapshot(path: string, pin?: string) {
    const fromDirectory = await localPath(projectRoot, path)
    const release = await discoverDocumentation(fromDirectory, software, { projectRoot })
    if (release.status !== "opened")
      throw new Error("Cannot open " + software + " in " + path + " (" + release.status + ").")
    if (pin && pin !== release.inventoryRevision)
      throw new Error("Documentation inventory differs from the requested pin in " + path + ".")
    return {
      fromDirectory,
      version: release.software.version,
      inventoryRevision: release.inventoryRevision,
    }
  }
  const [before, after] = await Promise.all([
    snapshot(input.before, input.beforePin),
    snapshot(input.after, input.afterPin),
  ])
  if (before.fromDirectory === after.fromDirectory)
    throw new Error("Choose two separate consumer directories.")
  const { reviewDocumentationUpgrade } = await import("@docs-sdk-dev/linker/upgrade").catch(
    (error) => {
      if (error?.code === "ERR_MODULE_NOT_FOUND" && error.message.includes("@docs-sdk-dev/linker"))
        throw new DocsError(
          "DOCS_LINKER_MISSING",
          "Install @docs-sdk-dev/linker to compare releases.",
        )
      throw error
    },
  )
  const files = await Promise.all(
    (input.files ?? []).map(async (path) => {
      if (!/\.[cm]?tsx?$/.test(path)) throw new Error("Choose TypeScript consumer files.")
      return {
        before: await localPath(before.fromDirectory, path),
        after: await localPath(after.fromDirectory, path),
        role: "source" as const,
      }
    }),
  )
  type Inspection = ReturnType<
    typeof import("@docs-sdk-dev/typescript/upgrade").inspectUpgradeFiles
  >
  let diagnostics: Inspection["diagnostics"] = []
  const inspect: UpgradeInspection = async ({ directory, publication, context }) => {
    const { inspectUpgradeFiles } = await import("@docs-sdk-dev/typescript/upgrade").catch(
      (error) => {
        if (error?.code === "ERR_MODULE_NOT_FOUND")
          throw new Error("Install @docs-sdk-dev/typescript to check TypeScript consumers.")
        throw error
      },
    )
    const facts = new Map<string, Provenance[]>()
    for (const name of Object.keys(publication.exports)) {
      const fact = await publication.readExport(name, context)
      if (fact.status === "exact" && fact.kind === "entity") facts.set(name, fact.value.provenance)
    }
    const reviewed = inspectUpgradeFiles({
      packageDirectory: directory,
      facts: Object.fromEntries(facts),
      files,
    })
    diagnostics = reviewed.diagnostics
    return reviewed.uses
  }
  const report = await reviewDocumentationUpgrade({
    software,
    before,
    after,
    projectRoot,
    context: input.context,
    migrationExport: input.migration,
    examples: input.examples,
    ...(files.length && { inspect }),
  })
  const changes = report.changes.map(
    ({ name, reason, relevance, evidence, documents, staleReferences }) => ({
      name,
      reason,
      relevance,
      documents: documents.map((item) => item.entity),
      staleReferences: staleReferences.map((item) => item.entity),
      uses: (evidence?.uses ?? []).map((use) => ({
        ...use,
        source: relative(before.fromDirectory, use.source),
      })),
      unchecked: (evidence?.unchecked ?? []).map((line) =>
        line.replaceAll(before.fromDirectory + "/", ""),
      ),
    }),
  )
  const checks = diagnostics.map((item) => ({
    file: relative(before.fromDirectory, item.before),
    status: item.status,
    introduced: item.status === "checked" ? item.introduced : [],
    baseline: item.status === "checked" ? item.baseline : [],
  }))
  const lines = ["# " + software + " " + before.version + " → " + after.version]
  for (const [level, heading] of [
    ["related", "Review affected uses"],
    ["unchecked", "Verify manually"],
    ["unrelated-in-checked-scope", "No use in the inspected files"],
  ]) {
    const items = changes.filter((change) => change.relevance === level)
    if (!items.length) continue
    lines.push("", "## " + heading, "")
    for (const change of items) {
      lines.push("- " + change.name + " — " + change.reason)
      for (const use of change.uses) lines.push("  - " + use.source + ":" + use.line)
      for (const ref of change.staleReferences)
        lines.push("  - Update the stale reference in " + ref)
      for (const issue of change.unchecked) lines.push("  - " + issue)
    }
  }
  if (!changes.length) lines.push("", "No changed exports in the selected context.")
  if (!files.length)
    lines.push("", "No consumer files checked. Pass --file to inspect TypeScript uses.")
  for (const edition of report.removedEditions)
    lines.push("", "Removed edition of " + edition.name + " " + JSON.stringify(edition.context))
  for (const check of checks) {
    if (check.status !== "checked") lines.push("", "Not checked — " + check.file)
    for (const issue of check.introduced)
      lines.push("", check.file + ":" + issue.line + " TS" + issue.code + " " + issue.message)
  }
  const guides = [
    ...(report.migration ? [{ name: input.migration!, result: report.migration }] : []),
    ...report.examples,
  ]
  for (const { name, result } of guides)
    lines.push(
      "",
      "## " + name,
      "",
      result.status === "exact" && result.kind === "markdown"
        ? result.value.markdown
        : result.status === "exact"
          ? "This export is a semantic fact."
          : "Unavailable (" + result.status + ").",
    )
  return {
    software,
    before: { version: before.version, inventoryRevision: before.inventoryRevision },
    after: { version: after.version, inventoryRevision: after.inventoryRevision },
    context: report.context,
    changes,
    checks,
    removedEditions: report.removedEditions,
    guides,
    markdown: lines.join("\n") + "\n",
  }
}
