import { pageReferenceSpans } from "@docs-sdk-dev/core/internal/page-source"
import {
  exampleReferences,
  type AutopilotLocation,
  type AutopilotCodeChange,
} from "@docs-sdk-dev/node/internal/authoring"

export const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export function mentionPattern({ kind, name }: AutopilotCodeChange) {
  const search =
    kind === "declaration"
      ? name.split(".").at(-1)!
      : kind === "endpoint"
        ? name.slice(name.indexOf(" ") + 1)
        : name
  // Common property names (from, to, color) occur in prose. Count code-like uses.
  const mention =
    kind === "declaration" && name.includes(".")
      ? "(?:" +
        escaped(name) +
        "|(?<=[.`'\"])" +
        escaped(search) +
        "|" +
        escaped(search) +
        "(?=\\s*[=:(?]))"
      : escaped(search)
  return new RegExp("(?<![a-zA-Z0-9_$])" + mention + "(?![a-zA-Z0-9_$])", "g")
}

type Span = ReturnType<typeof pageReferenceSpans>[number]

export function referenceIndex(file: string, source: string) {
  let spans: Span[]
  try {
    spans = pageReferenceSpans(source, file)
  } catch {
    // Unrecognized third-party Markdown is still searchable. Never offer a
    // structured edit or a dismissal for a location we could not parse.
    return
  }
  const examples = new Map<Span, ReturnType<typeof exampleReferences>>()
  const visible = new Map<number, Span[]>()
  for (const span of spans) {
    if (span.destination) continue
    const group = visible.get(span.blockStart) ?? []
    group.push(span)
    visible.set(span.blockStart, group)
  }
  const lines = [0]
  for (const match of source.matchAll(/\n/g)) lines.push(match.index + 1)
  return (pattern: RegExp) => {
    const hits: AutopilotLocation[] = []
    const imports: AutopilotLocation[] = []
    const excerpts = new Map<number, string>()
    let index = 0
    let line = 0
    const occurrences = new Map<string, { part: number; next: number; count: number }>()
    const destinations = new Set<Span>()
    for (const { index: start, 0: matched } of source.matchAll(pattern)) {
      while (spans[index] && spans[index]!.end <= start) index++
      const span = spans[index]
      if (!span) break
      if (start < span.start || start + matched.length > span.end) continue
      if (span.destination) {
        if (destinations.has(span) || span.destination.label.search(pattern) >= 0) continue
        destinations.add(span)
      }
      while (lines[line + 1] !== undefined && start >= lines[line + 1]!) line++
      const { blockStart, blockLine, blockEnd, language } = span
      excerpts.set(blockStart, source.slice(blockStart, blockEnd))
      const value = span.destination?.label ?? matched
      const offset = span.destination?.start ?? start
      const key = blockStart + ":" + value
      const cursor = occurrences.get(key) ?? { part: 0, next: blockStart, count: 0 }
      // URLs, comment text and fence headers are absent from DOM text ranges.
      const parts = visible.get(blockStart) ?? []
      while (cursor.part < parts.length) {
        const part = parts[cursor.part]!
        if (part.start >= offset) break
        const segment = source.slice(Math.max(part.start, cursor.next), Math.min(part.end, offset))
        cursor.count += segment.split(value).length - 1
        if (part.end > offset) break
        cursor.part++
      }
      const occurrence = cursor.count
      cursor.next = offset
      occurrences.set(key, cursor)
      const hit: AutopilotLocation = {
        line: line + 1,
        column: start - lines[line]! + 1,
        blockLine,
        value,
        occurrence,
        kind: span.kind,
      }
      if (language && /^(?:[cm]?[jt]sx?|typescript|javascript)$/i.test(language)) {
        let example = examples.get(span)
        if (!example) {
          example = exampleReferences(source.slice(span.start, span.end), language)
          examples.set(span, example)
        }
        const at = start - span.start
        if (example.imports.some(([from, to]) => at >= from && at < to)) {
          imports.push({ ...hit, kind: "api" })
          continue
        }
        const args = example.calls.get(at)
        if (args !== undefined) hit.arguments = args
      }
      hits.push(hit)
    }
    return { locations: hits.length ? hits : imports, excerpts: [...excerpts.values()] }
  }
}
