import {
  canonicalJson,
  DocsError,
  matchesCondition,
  resolveContext,
  type Context,
} from "@docs-sdk-dev/reader"
import { dimensionDirectories } from "./dimension-directories.js"
import type { StandardSchemaV1 } from "./frontmatter.js"
import type { SourceContext } from "./source.js"
import type { DerivationOverlay } from "./content-derivation.js"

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

interface DataVariant {
  context: Context
  source: string
  revision: string
  data: Record<string, unknown>
}

interface FieldEdit {
  path: string[]
  value: unknown
  from?: unknown
}

function invalid(source: string, message: string): never {
  throw new DocsError("DOCS_DATA_INVALID", message, { source })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

function edits({ data, source }: DataVariant): FieldEdit[] | undefined {
  if (!Object.hasOwn(data, "$overlay")) return
  if (Object.keys(data).length !== 1 || !Array.isArray(data.$overlay))
    invalid(source, "Use a $overlay array of field edits.")
  const seen = new Set<string>()
  return data.$overlay.map((entry: unknown) => {
    if (
      !isRecord(entry) ||
      !Array.isArray(entry.path) ||
      !entry.path.length ||
      !entry.path.every((part) => typeof part === "string" && part.length > 0) ||
      !Object.hasOwn(entry, "value") ||
      Object.keys(entry).some((key) => !["path", "value", "from"].includes(key))
    )
      invalid(source, "Each edit requires a field path, a value, and an optional from value.")
    const key = canonicalJson(entry.path)
    if (seen.has(key)) invalid(source, "Duplicate overlay field " + key + ".")
    seen.add(key)
    return entry as unknown as FieldEdit
  })
}

function field(data: Record<string, unknown> | undefined, path: readonly string[], source: string) {
  const key = path.at(-1)!
  let owner: unknown = data
  for (const part of path.slice(0, -1)) {
    if (!isRecord(owner) || !Object.hasOwn(owner, part))
      invalid(source, "Unknown overlay field " + canonicalJson(path) + ".")
    owner = owner[part]
  }
  if (!isRecord(owner) || !Object.hasOwn(owner, key))
    invalid(source, "Unknown overlay field " + canonicalJson(path) + ".")
  return { owner, key }
}

/** Paths of upstream fields that hold text. An overlay replaces a list as one field. */
function textFields(value: unknown, path: string[] = []): string[][] {
  if (typeof value === "string") return value.trim() ? [path] : []
  if (Array.isArray(value)) return value.some((item) => textFields(item).length) ? [path] : []
  if (isRecord(value))
    return Object.entries(value).flatMap(([key, item]) => textFields(item, [...path, key]))
  return []
}

/**
 * Field-level review of an overlaid variant. A field is reviewed when an applied edit at or above it records the
 * upstream `from` value, which the build verifies. Every other upstream text field is pending.
 */
function overlayReview(
  overlays: readonly DataVariant[],
  original: Record<string, unknown> | undefined,
  applied: readonly { path: readonly string[]; verified: boolean }[],
): DerivationOverlay | undefined {
  const owner = overlays.reduce<DataVariant | undefined>(
    (best, variant) =>
      !best || Object.keys(variant.context).length >= Object.keys(best.context).length
        ? variant
        : best,
    undefined,
  )
  if (!owner) return
  const reviewed = new Set(
    applied.filter(({ verified }) => verified).map(({ path }) => canonicalJson(path)),
  )
  return {
    source: owner.source,
    pending: textFields(original).filter(
      (path) => !path.some((_, index) => reviewed.has(canonicalJson(path.slice(0, index + 1)))),
    ),
  }
}

/** Resolve explicit edits at field granularity. Plain objects still describe complete variants. */
export function resolveDimensionData(
  variants: readonly DataVariant[],
  context: Context,
  defaults?: Record<string, unknown>,
) {
  const complete: DataVariant[] = []
  const fields = new Map<string, { edit: FieldEdit; variant: DataVariant; context: Context }[]>()
  const seen = new Map<string, string>()
  const overlays: DataVariant[] = []
  for (const variant of variants) {
    const selector = canonicalJson(variant.context)
    const prior = seen.get(selector)
    if (prior)
      throw new DocsError(
        "DOCS_DATA_CONFLICT",
        "Duplicate data variant also defined at " + prior + ".",
        {
          source: variant.source,
        },
      )
    seen.set(selector, variant.source)
    if (!matchesCondition(variant.context, context)) continue
    const overlay = edits(variant)
    if (overlay) {
      overlays.push(variant)
      for (const edit of overlay) {
        const key = canonicalJson(edit.path)
        const candidates = fields.get(key) ?? []
        candidates.push({ edit, variant, context: variant.context })
        fields.set(key, candidates)
      }
    } else complete.push(variant)
  }
  const selected = resolveContext(complete, context)
  if (selected.status === "ambiguous")
    throw new DocsError("DOCS_DATA_CONFLICT", "Multiple equally specific data variants match.", {
      source: complete[0]?.source,
    })
  const base = selected.status === "exact" ? selected.value : undefined
  const original = complete.find(({ context }) => !Object.keys(context).length)?.data ?? defaults
  const provenance = new Map<string, { source: string; revision: string }>()
  if (base) provenance.set(base.source, { source: base.source, revision: base.revision })
  if (!fields.size) {
    const review = overlayReview(overlays, original, [])
    if (base)
      return {
        data: base.data,
        provenance: [...provenance.values()],
        paths: undefined,
        applied: [],
        ...(review && { review }),
      }
    if (defaults)
      return { data: defaults, provenance: [], paths: [], applied: [], ...(review && { review }) }
    return
  }
  if (!base && !defaults)
    invalid(fields.values().next().value![0]!.variant.source, "An overlay requires base data.")

  const data = structuredClone(base?.data ?? defaults!)
  const applied: { path: string[]; source: string; verified: boolean }[] = []
  const appliedPaths = new Set<string>()
  const ancestorPaths = new Set<string>()
  for (const [label, candidates] of fields) {
    const choices = candidates.map((candidate) => ({ context: candidate.context, candidate }))
    const result = resolveContext<{ context: Context; candidate?: (typeof candidates)[number] }>(
      base ? [...choices, { context: base.context }] : choices,
      context,
    )
    if (result.status === "ambiguous")
      throw new DocsError("DOCS_DATA_CONFLICT", "Multiple overlays match field " + label + ".", {
        source: candidates[0]!.variant.source,
      })
    if (result.status !== "exact" || !result.value.candidate) continue
    const { edit, variant } = result.value.candidate
    const { path } = edit
    // Match against already applied paths in both directions, without scanning the overlay.
    const prefixes = path.slice(1).map((_, index) => canonicalJson(path.slice(0, index + 1)))
    if (ancestorPaths.has(label) || prefixes.some((prefix) => appliedPaths.has(prefix)))
      invalid(variant.source, "Overlapping overlay field " + label + ".")
    appliedPaths.add(label)
    for (const prefix of prefixes) ancestorPaths.add(prefix)
    applied.push({ path, source: variant.source, verified: Object.hasOwn(edit, "from") })
    const { owner, key } = field(data, path, variant.source)
    if (Object.hasOwn(edit, "from")) {
      const upstream = field(original, path, variant.source)
      if (canonicalJson(upstream.owner[upstream.key]) !== canonicalJson(edit.from))
        throw new DocsError(
          "DOCS_OVERLAY_STALE",
          "Review the changed upstream value for overlay field " + label + ".",
          { source: variant.source, field: path.join(".") },
        )
    }
    owner[key] = edit.value
    provenance.set(variant.source, { source: variant.source, revision: variant.revision })
  }
  const review = overlayReview(overlays, original, applied)
  return {
    data,
    provenance: [...provenance.values()],
    paths: base ? undefined : applied.map(({ path }) => path),
    applied: applied.map(({ path, source }) => ({ path, source })),
    ...(review && { review }),
  }
}

/** Read private build inputs through Source so additions and edits invalidate its cache. */
export async function readDimensionData<Data>(
  host: Pick<SourceContext, "glob" | "read">,
  path: string,
  schema: StandardSchemaV1<unknown, Data>,
  defaults?: Record<string, unknown>,
  requests: readonly Context[] = [],
): Promise<
  {
    context: Context
    data: Data
    source: string
    revision: string
    provenance: { source: string; revision: string }[]
    paths?: readonly (readonly string[])[]
    /** Present when field overlays apply. Filter `pending` to the fields a record reads before attaching it. */
    review?: DerivationOverlay
  }[]
> {
  const filename = path.slice(path.lastIndexOf("/") + 1)
  const captured: DataVariant[] = []
  for (const source of host.glob("**/" + filename)) {
    const placement = dimensionDataPath(source)
    if (placement.path !== path) continue
    const { text, revision } = await host.read(source)
    captured.push({
      context: placement.context,
      data: parseDimensionData(text, source),
      source,
      revision,
    })
  }
  const placements = new Map(
    captured.map(({ context, source }) => [canonicalJson(context), { context, source }]),
  )
  for (const context of requests) {
    const key = canonicalJson(context)
    if (!placements.has(key) && captured.some((file) => matchesCondition(file.context, context)))
      placements.set(key, { context, source: path })
  }
  return Promise.all(
    [...placements.values()].map(async ({ context, source }) => {
      const resolved = resolveDimensionData(captured, context, defaults)
      if (!resolved) invalid(source, "An overlay requires base data.")
      const { data, provenance, paths, review } = resolved
      const result = await schema["~standard"].validate(data)
      if (result.issues) invalid(source, result.issues[0]?.message ?? "Invalid data.")
      return {
        context,
        data: result.value,
        source,
        revision:
          captured.find((file) => file.source === source)?.revision ??
          provenance.at(-1)?.revision ??
          "",
        provenance,
        paths,
        ...(review && { review }),
      }
    }),
  )
}
