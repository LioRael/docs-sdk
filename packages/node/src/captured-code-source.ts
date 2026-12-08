import { posix } from "node:path"
import { DocsError, isSourceAssetPath, type ReadSource } from "@docs-sdk-dev/core"

const languages: Readonly<Record<string, string>> = {
  ".ts": "ts",
  ".tsx": "tsx",
  ".mts": "ts",
  ".cts": "ts",
  ".js": "js",
  ".jsx": "jsx",
  ".mjs": "js",
  ".cjs": "js",
  ".vue": "vue",
  ".svelte": "svelte",
  ".css": "css",
  ".rs": "rust",
  ".py": "python",
  ".go": "go",
  ".swift": "swift",
  ".sh": "sh",
  ".sql": "sql",
}
const marker =
  /^\s*(?:\/\/|#|--|\/\*|<!--)\s*#?(region|endregion)(?:\s+([\w.-]+))?\s*(?:\*\/|-->)?\s*$/

export async function capturedCodeSource(
  read: ReadSource,
  path: string,
  region: string | undefined,
  at: { source: string; line?: number },
) {
  const fail = (message: string): never => {
    throw new DocsError("DOCS_CONTENT_REFERENCE", message, at)
  }
  const local = path.replace(/^\.\//, "")
  const file = posix.normalize(posix.join(posix.dirname(at.source), local))
  const ext = posix.extname(file).toLowerCase()
  const language = languages[ext]
  if (
    posix.isAbsolute(local) ||
    !isSourceAssetPath(file) ||
    /^(?:public|protected-assets|sources|node_modules)\//.test(file) ||
    file.split("/").some((part) => part.startsWith(".")) ||
    !language
  )
    return fail("Choose a source code file relative to this document's directory.")
  const input = await read(file).catch((error: unknown) => {
    if (error instanceof DocsError && error.code === "DOCS_SOURCE_MISSING")
      return fail("The CodeBlock source is missing from the authorized capture.")
    throw error
  })
  if (input.git || input.text.includes("\0") || input.text.length > 64 * 1024)
    return fail(
      "The CodeBlock source is missing or is not a captured local text file of at most 64 KiB.",
    )
  const lines = input.text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n")
  let start = 0
  let end = lines.length
  if (region !== undefined) {
    const open: { name?: string; line: number }[] = []
    const matches: { start: number; end: number }[] = []
    for (const [line, text] of lines.entries()) {
      const found = marker.exec(text)
      if (!found) continue
      const [, kind, name] = found
      if (kind === "region") open.push({ name, line })
      else {
        const pair = open.pop()
        if (!pair || (name && pair.name !== name))
          return fail("Unbalanced CodeBlock regions in " + local + ".")
        if (pair.name === region) matches.push({ start: pair.line + 1, end: line })
      }
    }
    if (open.length || matches.length !== 1)
      return fail("Expected exactly one closed CodeBlock region " + region + " in " + local + ".")
    start = matches[0]!.start
    end = matches[0]!.end
  }
  if (start === end) return fail("The CodeBlock source region is empty.")
  return {
    text: lines.slice(start, end).join("\n"),
    language,
    provenance: { source: file, revision: input.revision, range: { start: start + 1, end } },
  }
}
