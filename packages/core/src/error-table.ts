import { DocsError } from "./model.js"

/** A located diagnostic and the Markdown that explains how to recover from it. */
export interface ErrorEntry {
  code: string
  anchor: string
  recovery: string
  line: number
  example?: string
  exampleLine?: number
}

/**
 * Parse a two-column code and recovery table under each explicitly anchored H2.
 * A block quote starting with the same inline code supplies one worked example.
 */
export function readErrorTable(text: string, source: string) {
  const groups: { id: string; title: string; errors: ErrorEntry[] }[] = []
  const byCode = new Map<string, ErrorEntry>()
  const ids = new Set<string>()
  let current: (typeof groups)[number] | undefined
  let fence: string | undefined
  for (const [index, row] of text.split(/\r?\n/).entries()) {
    const line = index + 1
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(row)?.[1]
    if (fence) {
      if (marker?.startsWith(fence) && row.trim() === marker) fence = undefined
      continue
    }
    if (marker) {
      fence = marker
      continue
    }
    const invalid = (message: string) =>
      new DocsError("DOCS_SOURCE_INVALID", message, { source, line })
    if (/^##\s/.test(row)) {
      const heading = /^##\s+(.+?)\s+\[#([a-z0-9]+(?:-[a-z0-9]+)*)\]\s*$/.exec(row)
      current = heading ? { id: heading[2]!, title: heading[1]!, errors: [] } : undefined
      continue
    }
    const example = /^>\s+`([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*)`\s+(.+?)\s*$/.exec(row)
    if (example) {
      const entry = byCode.get(example[1]!)
      if (!entry || entry.example || !current?.errors.includes(entry))
        throw invalid("Expected one example after its diagnostic row.")
      entry.example = example[2]!
      entry.exampleLine = line
      continue
    }
    const match = /^\|\s*`([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*)`\s*\|\s*(.*?)\s*\|\s*$/.exec(row)
    if (!match) continue
    if (!current) throw invalid("Give the diagnostic group an explicit heading ID.")
    const code = match[1]!
    if (byCode.has(code)) throw invalid("Repeated diagnostic code " + code + ".")
    if (!match[2] || /(?<!\\)\|/.test(match[2]))
      throw invalid("Expected a single recovery cell for " + code + ".")
    if (!current.errors.length) {
      if (ids.has(current.id)) throw invalid("Repeated diagnostic group " + current.id + ".")
      groups.push(current)
      ids.add(current.id)
    }
    const entry = {
      code,
      recovery: match[2]!.replaceAll("\\|", "|"),
      line,
      anchor: code.toLowerCase().replaceAll("_", "-"),
    }
    current.errors.push(entry)
    byCode.set(code, entry)
  }
  if (!groups.length)
    throw new DocsError(
      "DOCS_SOURCE_INVALID",
      "Expected a diagnostic table under an anchored heading.",
      { source },
    )
  return groups
}
