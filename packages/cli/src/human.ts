import type { ProjectReading } from "@docs-sdk-dev/core/adaptive"
import { diagnosticURL, type lookupErrors } from "./error-guide.js"
import { readFileSync } from "node:fs"
import { join } from "node:path"

export interface Style {
  red(text: string): string
  yellow(text: string): string
  green(text: string): string
  dim(text: string): string
  bold(text: string): string
}
const paint = (code: number) => (text: string) => `\x1b[${code}m${text}\x1b[0m`
export const plain: Style = {
  red: (text) => text,
  yellow: (text) => text,
  green: (text) => text,
  dim: (text) => text,
  bold: (text) => text,
}
const colors: Style = {
  red: paint(31),
  yellow: paint(33),
  green: paint(32),
  dim: paint(2),
  bold: paint(1),
}

/** Colors for a terminal that accepts them; https://no-color.org turns them off. */
export const styleFor = (
  terminal: boolean,
  environment: Readonly<Record<string, string | undefined>>,
) =>
  terminal && environment.NO_COLOR === undefined && environment.TERM !== "dumb" ? colors : plain

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`

/** The project line a location names, numbered, when the file can be read. */
function excerpt(root: string, source: string, line: number, style: Style) {
  try {
    const text = readFileSync(join(root, source), "utf8").split("\n")[line - 1]
    return text === undefined ? [] : [style.dim(`  ${line} | `) + text.trimEnd()]
  } catch {
    return []
  }
}

function location(record: Record<string, unknown>) {
  const source = typeof record.source === "string" ? record.source : undefined
  const line = typeof record.line === "number" ? record.line : undefined
  return { source, line, text: source ? `${source}${line ? `:${line}` : ""}` : undefined }
}

/** Each diagnostic as its severity, code and location, then its message and the source line it names. */
export function formatDiagnostics(
  diagnostics: readonly Record<string, unknown>[],
  root: string,
  style: Style,
) {
  return (
    diagnostics
      .map((diagnostic) => {
        const where = location(diagnostic)
        const guide = diagnosticURL(diagnostic.code)
        const severity = String(diagnostic.severity ?? "error")
        const label =
          severity === "error"
            ? style.red(style.bold(severity))
            : severity === "warning"
              ? style.yellow(style.bold(severity))
              : style.bold(severity)
        return [
          `${label} ${style.bold(String(diagnostic.code ?? ""))}${where.text ? "  " + where.text : ""}`,
          `  ${String(diagnostic.message ?? "")}`,
          ...(where.source && where.line ? excerpt(root, where.source, where.line, style) : []),
          ...(guide ? [style.dim("  " + guide)] : []),
        ].join("\n")
      })
      .join("\n\n") + "\n"
  )
}

interface Finding {
  contract: string
  severity: string
  entity: string
  message: string
  waived?: string
  evidence?: readonly { source: string; range?: { start: number } }[]
}
interface CheckReport {
  status: string
  checked: number
  summary: { errors: number; warnings: number; waived: number }
  findings: Finding[]
}

function formatCheck(report: CheckReport, root: string, style: Style) {
  const order = ["error", "warning", "info"]
  const findings = [...report.findings].sort(
    (left, right) =>
      Number(!!left.waived) - Number(!!right.waived) ||
      order.indexOf(left.severity) - order.indexOf(right.severity),
  )
  const blocks = findings.map((finding) => {
    const evidence = finding.evidence?.[0]
    const diagnostic = {
      severity: finding.waived ? "waived" : finding.severity,
      code: finding.contract,
      message: finding.message,
      ...(evidence && {
        source: evidence.source,
        ...(evidence.range && { line: evidence.range.start }),
      }),
    }
    const text = formatDiagnostics([diagnostic], root, style).trimEnd()
    return [
      text,
      style.dim(`  ${finding.entity}`),
      ...(finding.waived ? [style.dim(`  Waived: ${finding.waived}`)] : []),
    ].join("\n")
  })
  const { errors, warnings, waived } = report.summary
  const counts = `${plural(errors, "error")}, ${plural(warnings, "warning")}${waived ? `, ${waived} waived` : ""}`
  const summary =
    report.status === "pass"
      ? `${style.green("✓")} Checked ${plural(report.checked, "fact")}: ${counts}.`
      : `${style.red("✗")} Checked ${plural(report.checked, "fact")}: ${counts}.`
  return [...blocks, summary].join("\n\n") + "\n"
}

function formatWorkflow(command: string | undefined, value: Record<string, unknown>, style: Style) {
  const lines: string[] = []
  if (command === "explain" && value.target) {
    lines.push(style.bold(String(value.route ?? value.target)))
    if (value.status !== "exact") lines.push(String(value.reason ?? value.status))
    if (value.source) lines.push("Source " + value.source)
    if (value.discovery) lines.push("Discovered through " + value.discovery)
    if (value.enabledBy) lines.push("Enabled through " + value.enabledBy)
    if (Array.isArray(value.contributedBy) && value.contributedBy.length)
      lines.push("Contributed by " + value.contributedBy.join(", "))
    if (value.theme) lines.push("Theme " + value.theme)
    if (value.layout !== undefined) lines.push("Layout " + value.layout)
    const context = value.context as
      { dimensions: Record<string, string>; defaults: string[]; locked?: string[] } | undefined
    if (context) {
      const dimensions = Object.entries(context.dimensions).map(([key, value]) => key + "=" + value)
      if (dimensions.length) lines.push("Edition " + dimensions.join(" · "))
      if (context.defaults.length) lines.push("Context defaults " + context.defaults.join(", "))
      if (context.locked?.length) lines.push("Context locks " + context.locked.join(", "))
    }
    const template = value.template as { id?: string; source?: string } | undefined
    if (template?.id)
      lines.push("Template " + template.id + (template.source ? " · " + template.source : ""))
    const outline = value.outline as
      { selection: string; name?: string; source?: string; definition?: string } | undefined
    if (outline)
      lines.push(
        "Outline " +
          (outline.name ?? outline.selection) +
          (outline.source ? " · " + outline.source : "") +
          (outline.definition && outline.definition !== outline.source
            ? " · " + outline.definition
            : ""),
      )
    const navigation = value.navigation as
      { directory: string; views: { name: string; placements: { title: string }[] }[] } | undefined
    if (navigation) {
      lines.push("Directory navigation " + navigation.directory)
      for (const { name, placements } of navigation.views)
        lines.push(
          "  " +
            name +
            (placements.length
              ? " · " + placements.map(({ title }) => title).join(" / ")
              : " · omitted"),
        )
    }
    const fields = [
      "defaults",
      "resources",
      "candidates",
      "dependencies",
      "sections",
      "variants",
    ] as const
    for (const field of fields) {
      const values = value[field]
      if (Array.isArray(values) && values.length) {
        lines.push(style.bold(field[0]!.toUpperCase() + field.slice(1)))
        for (const entry of values) {
          const record = entry as Record<string, unknown>
          const parts = [
            record.kind,
            record.id ?? record.field ?? record.type ?? record.key,
            record.action,
            record.route,
            record.file ?? record.source ?? record.sources,
            record.target,
            record.derivedFrom,
          ]
            .flat()
            .filter(Boolean)
          if (parts.length) lines.push("  " + parts.join(" · "))
        }
      }
    }
    if (value.kind === "extension" && value.dependencies)
      lines.push(JSON.stringify(value.dependencies, null, 2))
  } else if (command === "new" && value.file) {
    lines.push(style.bold((value.status === "applied" ? "Created " : "Create ") + value.file))
    if (value.route) lines.push("Route " + value.route)
    if (value.status !== "applied" && value.source) lines.push("", String(value.source).trimEnd())
  } else if ((command === "move" || command === "rename") && Array.isArray(value.files)) {
    lines.push(style.bold(value.status ? String(value.status) : "Proposed changes"))
    for (const change of value.files) {
      if (typeof change === "string") lines.push("  " + change)
      else
        lines.push(
          "  " +
            (change.before === null ? "add " : change.after === null ? "remove " : "edit ") +
            change.file,
        )
    }
    for (const { before, after } of (value.routes as
      { before: string; after: string }[] | undefined) ?? [])
      lines.push("  " + before + " → " + after)
    for (const { code, source, line, message } of (value.findings as
      Record<string, unknown>[] | undefined) ?? [])
      lines.push("  " + code + " " + source + (line ? ":" + line : "") + " · " + message)
    if (!value.status && value.findings && (value.findings as unknown[]).length)
      lines.push("Run with --json for exact source edits.")
  } else if (command === "fix" && Array.isArray(value.repairs)) {
    lines.push(style.bold(plural(value.repairs.length, "reviewable repair")))
    for (const repair of value.repairs) {
      lines.push("  " + repair.file + " · " + plural(repair.edits.length, "link"))
      lines.push("  Apply with --apply " + repair.review)
    }
    for (const { code, source, message } of (value.diagnostics as
      Record<string, unknown>[] | undefined) ?? [])
      lines.push("  " + code + (source ? " " + source : "") + " · " + message)
  } else if (command === "fix" && value.status === "applied") {
    lines.push(style.bold("Repaired " + value.file))
  } else if (command === "skills" && Array.isArray(value.skills)) {
    lines.push(style.bold(plural(value.skills.length, "enabled extension Skill")))
    for (const skill of value.skills) {
      lines.push("  " + skill.extension + " · " + skill.package + "@" + skill.version)
      for (const task of skill.tasks) lines.push("  " + task)
      if (skill.markdown) lines.push("", String(skill.markdown).trimEnd())
    }
  }
  if (!lines.length) return undefined
  if (value.review && (!value.status || value.status === "preview"))
    lines.push("", "Apply with --apply " + value.review)
  return lines.join("\n") + "\n"
}

/**
 * A command's result as text, or undefined to print JSON: commands without a text form keep their JSON, which is
 * readable and complete.
 */
export function formatResult(
  command: string | undefined,
  result: unknown,
  root: string,
  style: Style,
): string | undefined {
  if (!result || typeof result !== "object") return undefined
  const value = result as Record<string, unknown>
  if (command === "error" && Array.isArray(value.matches)) {
    const { version, matches, unknown } = result as ReturnType<typeof lookupErrors>
    const lines = [style.bold("Docs SDK " + version)]
    for (const { code, recovery, url, example } of matches) {
      lines.push("", style.bold(code), recovery)
      if (example) lines.push(example)
      lines.push(style.dim(url))
    }
    if (unknown.length) lines.push("", "Unknown in this release: " + unknown.join(", "))
    if (!matches.length && !unknown.length)
      lines.push("Paste a message containing a DOCS_ diagnostic code.")
    return lines.join("\n") + "\n"
  }
  if (command === "upgrade-guide" && typeof value.markdown === "string") return value.markdown
  if (command === "connect" && typeof value.url === "string") {
    const reading = value.reading as ProjectReading | undefined
    return (
      [
        ...(reading
          ? [
              style.bold(reading.guide?.title ?? "Select a framework with --context."),
              ...(reading.guide?.description ? [reading.guide.description] : []),
              ...reading.checks.map((check) =>
                [
                  check.status,
                  check.package,
                  check.observed,
                  check.source,
                  "requires " + check.required,
                ]
                  .filter(Boolean)
                  .join(" · "),
              ),
              ...(reading.command ? ["", reading.command, ""] : []),
            ]
          : []),
        value.url,
        ...((value.warnings as string[] | undefined) ?? []),
        ...(value.diff ? ["", String(value.diff)] : []),
      ].join("\n") + "\n"
    )
  }
  if (command === "check" && Array.isArray(value.findings) && value.summary)
    return formatCheck(value as unknown as CheckReport, root, style)
  if (command === "validate" && value.valid === true)
    return `${style.green("✓")} Valid: ${plural(Number(value.documents), "document")}, nothing written.\n`
  if (command === "build" && typeof value.directory === "string") {
    const phases =
      value.phasesMs && typeof value.phasesMs === "object"
        ? Object.entries(value.phasesMs)
            .map(([phase, ms]) => `${phase} ${ms} ms`)
            .join(", ")
        : ""
    return (
      `${style.green("✓")} Built ${plural(Number(value.documents), "document")} into ${value.directory}` +
      (value.webCache ? style.dim(` (web cache: ${value.webCache})`) : "") +
      ".\n" +
      (typeof value.webCacheReason === "string" ? style.dim(value.webCacheReason) + "\n" : "") +
      (phases ? `${style.dim(phases)}\n` : "")
    )
  }
  return formatWorkflow(command, value, style)
}
