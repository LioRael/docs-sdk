import { DocsError, type Context, resolveContext } from "@docs-sdk-dev/reader"
import { dimensionDataPath, parseDimensionData } from "@docs-sdk-dev/core/resources"
import type { Snapshot } from "./project-snapshot.js"

export function dimensionData(snapshot: Snapshot) {
  const index = new Map<
    string,
    { context: Context; source: string; input: { text: string; revision: string } }[]
  >()
  const invalid = (message: string, source: string) => {
    throw new DocsError("DOCS_DATA_INVALID", message, { source })
  }
  for (const [source, input] of snapshot.files) {
    if (!source.endsWith(".data.json") || input.git || !source.startsWith("content/")) continue
    const { path: key, context } = dimensionDataPath(source)
    const variants = index.get(key) ?? []
    variants.push({ context, source, input })
    index.set(key, variants)
  }
  function fields(value: unknown, source: string): Record<string, unknown> | undefined {
    if (value === undefined) return
    if (value === null || typeof value !== "object" || Array.isArray(value))
      return invalid("Expected a JSON object.", source)
    return Object.fromEntries(Object.entries(value))
  }
  return {
    fields,
    select(path: string, context: Context) {
      const result = resolveContext(index.get(path) ?? [], context)
      if (result.status === "ambiguous")
        throw new DocsError(
          "DOCS_DATA_CONFLICT",
          "Multiple equally specific data variants match.",
          {
            source: path,
          },
        )
      if (result.status !== "exact") return
      const { source, input } = result.value
      return { data: parseDimensionData(input.text, source), source, revision: input.revision }
    },
  }
}
