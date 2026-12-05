import { canonicalJson, DocsError, type Context } from "@docs-sdk-dev/reader"
import { dimensionDirectories } from "./dimension-directories.js"
import type { StandardSchemaV1 } from "./frontmatter.js"
import type { SourceContext } from "./source.js"

export function dimensionDataPath(source: string, code = "DOCS_DATA_INVALID") {
  const { directories, context } = dimensionDirectories(source.split("/"), (message) => {
    throw new DocsError(code, message, { source })
  })
  return { path: directories.join("/"), context }
}

export function parseDimensionData(text: string, source: string): Record<string, unknown> {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new DocsError("DOCS_DATA_INVALID", "Expected valid JSON.", { source })
  }
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new DocsError("DOCS_DATA_INVALID", "Expected a JSON object.", { source })
  return Object.fromEntries(Object.entries(value))
}

/** Read private build inputs through Source so additions and edits invalidate its cache. */
export async function readDimensionData<Data>(
  host: Pick<SourceContext, "glob" | "read">,
  path: string,
  schema: StandardSchemaV1<unknown, Data>,
): Promise<{ context: Context; data: Data; source: string; revision: string }[]> {
  const slash = path.lastIndexOf("/")
  const directory = slash < 0 ? "" : path.slice(0, slash + 1)
  const filename = path.slice(slash + 1)
  const seen = new Map<string, string>()
  const variants = []
  for (const source of host.glob(directory + "**/" + filename)) {
    const placement = dimensionDataPath(source)
    if (placement.path !== path) continue
    const { text, revision } = await host.read(source)
    const key = canonicalJson(placement.context)
    const prior = seen.get(key)
    if (prior)
      throw new DocsError(
        "DOCS_DATA_CONFLICT",
        "Duplicate data variant also defined at " + prior + ".",
        {
          source,
        },
      )
    seen.set(key, source)
    const result = await schema["~standard"].validate(parseDimensionData(text, source))
    if (result.issues)
      throw new DocsError("DOCS_DATA_INVALID", result.issues[0]?.message ?? "Invalid data.", {
        source,
      })
    variants.push({ context: placement.context, data: result.value, source, revision })
  }
  return variants
}
