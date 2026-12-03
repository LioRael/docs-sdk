import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Text output for people at a terminal. Agents and scripts read JSON: the CLI prints it when stdout is not a terminal
 * or when `--json` is given, so piping a command never changes its output.
 */
export type OutputFormat = "json" | "text"

/** `--json` or `--format json|text` choose; otherwise a terminal gets text and a pipe gets JSON. */
export function outputFormat(args: readonly string[], terminal: boolean): OutputFormat {
  if (args.includes("--json")) return "json"
  const flag = args.indexOf("--format")
  const value = flag === -1 ? undefined : args[flag + 1]
  if (value === "json" || value === "text") return value
  return terminal ? "text" : "json"
}

/** The arguments without the output flags, so commands that reject unknown options never see them. */
export function withoutOutputFlags(args: readonly string[]) {
  const flag = args.indexOf("--format")
  const value = flag === -1 ? undefined : args[flag + 1]
  return args.filter(
    (arg, index) =>
      arg !== "--json" &&
      !((value === "json" || value === "text") && (index === flag || index === flag + 1)),
  )
}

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
export const colors: Style = {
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
  if (command === "check" && Array.isArray(value.findings) && value.summary)
    return formatCheck(value as unknown as CheckReport, root, style)
  if (command === "validate" && value.valid === true)
    return `${style.green("✓")} Valid: ${plural(Number(value.documents), "document")}, nothing written.\n`
  if (command === "build" && typeof value.directory === "string")
    return (
      `${style.green("✓")} Built ${plural(Number(value.documents), "document")} into ${value.directory}` +
      (value.webCache ? style.dim(` (web cache: ${value.webCache})`) : "") +
      ".\n"
    )
  return undefined
}
