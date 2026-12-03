type Gap = {
  reason: string
  package?: string
  export?: string
  document?: string
  wanted?: string
  actual?: string
}
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)

/** A local export of public names and resolution outcomes. Exclude page bodies, paths, user queries and remote endpoints. */
export function documentationGapReport(input: unknown, result: unknown) {
  if (!record(result) || typeof result.status !== "string")
    throw new Error("Expected a documentation Context result.")
  const gaps: Gap[] = []
  const source =
    result.status === "unresolved-imports" && record(result.imports) ? result.imports : result
  for (const item of Array.isArray(source.gaps) ? source.gaps : []) {
    if (!record(item)) continue
    const reason = item.reason ?? item.status
    if (typeof reason !== "string") continue
    const gap: Gap = { reason }
    for (const key of ["package", "export", "document", "wanted", "actual"] as const)
      if (typeof item[key] === "string") gap[key] = item[key]
    gaps.push(gap)
  }
  if (!gaps.length && !["found", "exact", "redirect"].includes(result.status)) {
    const gap: Gap = { reason: result.status }
    if (record(input)) {
      if (typeof input.package === "string") gap.package = input.package
      if (typeof input.export === "string") gap.export = input.export
    }
    if (record(result.software) && typeof result.software.version === "string")
      gap.actual = result.software.version
    gaps.push(gap)
  }
  return {
    schemaVersion: 1,
    ...(record(input) && typeof input.intent === "string" && { intent: input.intent }),
    ...(result.status === "ambiguous" && { status: result.status }),
    gaps,
    ...(typeof result.totalGaps === "number" &&
      result.totalGaps > gaps.length && { total: result.totalGaps }),
  }
}
