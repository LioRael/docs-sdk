import { readFileSync } from "node:fs"
import { stripVTControlCharacters } from "node:util"

interface Recovery {
  recovery: string
  url: string
  example?: string
}

let bundled: { version: string; entries: Record<string, Recovery> } | undefined

// No project access, network request or catalog I/O on the normal success path.
function guide() {
  return (bundled ??= JSON.parse(
    readFileSync(new URL("../dist/diagnostics.json", import.meta.url), "utf8"),
  ) as NonNullable<typeof bundled>)
}

export function diagnosticURL(code: unknown): string | undefined {
  if (typeof code !== "string" || !code.startsWith("DOCS_")) return
  try {
    return guide().entries[code]?.url
  } catch {
    // An incomplete installation must not mask the original diagnostic.
    return
  }
}

export function lookupErrors(message: string) {
  const { version, entries } = guide()
  const matches: (Recovery & { code: string })[] = []
  const unknown: string[] = []
  const codes = new Set(
    stripVTControlCharacters(message).match(/\bDOCS_[A-Z0-9]+(?:_[A-Z0-9]+)*\b/g),
  )
  for (const code of codes) {
    const entry = entries[code]
    if (entry) matches.push({ code, ...entry })
    else if (!code.startsWith("DOCS_SDK_")) unknown.push(code)
  }
  return { status: matches.length ? "found" : "unknown", version, matches, unknown }
}
