import type { AutopilotFinding } from "@docs-sdk-dev/node/internal/authoring"
import type { showRun } from "./autopilot-store.js"

export function formatRun(run: Awaited<ReturnType<typeof showRun>>, markdown: boolean) {
  // Keep user-supplied findings on a single line. Quoted evidence cannot inject
  // rendered links, images, mentions, or task lists in an Actions summary.
  const quote = (value: string) => {
    const line = value.replace(/\s+/g, " ").trim()
    return markdown ? "`" + line.replaceAll("`", "ˋ") + "`" : line
  }
  const count = (amount: number, noun: string) => amount + " " + noun + (amount === 1 ? "" : "s")
  const groups: Record<AutopilotFinding["severity"], AutopilotFinding[]> = {
    error: [],
    warning: [],
    info: [],
  }
  for (const item of run.findings) groups[item.severity].push(item)
  const { error: errors, warning: warnings, info: notes } = groups
  const lines = [
    (markdown ? "## " : "") + "Docs Autopilot · " + run.status + " · " + run.state,
    "",
    [
      count(run.documents, "document"),
      count(run.pages, "editable page"),
      count(run.changes.length, "code change"),
      count(errors.length, "error"),
      count(warnings.length, "warning"),
      count(notes.length, "note"),
      count(run.files.length, "proposed file"),
    ].join(", ") + ".",
    "",
  ]
  if (run.request) lines.push("Request " + quote(run.request), "")
  if (run.agent) {
    const { summary, provider, attempts, bytes, tokens, sources, omittedPages } = run.agent
    lines.push(
      quote(provider) +
        " · " +
        count(attempts, "attempt") +
        " · " +
        bytes +
        " input bytes" +
        (tokens !== undefined ? " · " + tokens + " tokens" : "") +
        " · " +
        count(sources.length, "page") +
        " sent · " +
        omittedPages +
        " omitted",
      quote(summary),
      "",
    )
  }
  for (const comparison of run.comparisons)
    lines.push(
      "- " +
        quote(comparison.repository) +
        " · " +
        quote(comparison.base) +
        " · " +
        count(comparison.files.length, "input"),
    )
  for (const check of run.checks)
    lines.push(
      "- " + check.status + " · " + check.name + (check.detail ? " · " + quote(check.detail) : ""),
    )
  lines.push("")
  function finding(item: AutopilotFinding) {
    const change = item.change === undefined ? undefined : run.changes[item.change]
    const parts = [
      item.file && item.file + (item.line ? ":" + item.line : ""),
      item.target,
      item.message,
      change && [change.repository, change.file + ":" + change.line].join("/"),
    ]
    lines.push(
      "- " +
        item.severity +
        " · " +
        parts
          .filter((part): part is string => !!part)
          .map(quote)
          .join(" · "),
    )
  }
  for (const item of errors) finding(item)
  for (const item of warnings) finding(item)
  for (const { file, before, after, reasons } of run.files) {
    lines.push("", (markdown ? "### " : "") + quote(file), "", ...reasons.map(quote))
    // A draft pull request already shows the complete source diff.
    if (markdown) continue
    const old = before?.split("\n") ?? []
    const next = after.split("\n")
    let start = 0,
      tail = 0
    while (start < old.length && old[start] === next[start]) start++
    while (
      tail < Math.min(old.length, next.length) - start &&
      old[old.length - 1 - tail] === next[next.length - 1 - tail]
    )
      tail++
    lines.push(
      "",
      "@@ line " + (start + 1) + " @@",
      ...old.slice(start, old.length - tail).map((line) => "- " + line),
      ...next.slice(start, next.length - tail).map((line) => "+ " + line),
    )
  }
  if (notes.length) {
    const heading = count(notes.length, "informational note")
    lines.push("", markdown ? "<details><summary>" + heading + "</summary>" : heading, "")
    for (const item of notes) finding(item)
    if (markdown) lines.push("", "</details>")
  }
  lines.push("", "Review " + quote(run.review))
  if (run.status === "ready")
    lines.push(
      quote("docs autopilot " + (run.state === "applied" ? "revert" : "apply") + " " + run.review),
    )
  return lines.join("\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "") + "\n"
}
