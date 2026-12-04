import type { Artifact, Document } from "@docs-sdk-dev/core"
import { resolveContext } from "@docs-sdk-dev/reader"

type Example = NonNullable<Artifact["example"]>

/** Early requests may use the edition and locked choices. Open choices belong to the browser. */
export function selectedPageExample(example: Example, edition: Document["identity"]["dimensions"]) {
  const fixed = { ...edition }
  for (const key of example.contextScope?.locked ?? []) {
    const value = example.contextScope?.values[key]
    if (value !== undefined) fixed[key] = value
  }
  if (!example.variants)
    return Object.entries(example.context ?? {}).every(([key, value]) => fixed[key] === value)
      ? example
      : undefined
  if (
    example.variants.some(({ context }) =>
      Object.keys(context ?? {}).some((key) => !Object.hasOwn(fixed, key)),
    )
  )
    return undefined
  const selected = resolveContext(example.variants, fixed)
  return selected.status === "exact" ? selected.value : undefined
}
