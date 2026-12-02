import { DocsError } from "./model.js"

export interface Dimension {
  /** Omit to discover the distinct values published for a document. */
  values?: readonly string[]
  default?: string
  fallback?: string
  label?: string
}
export type DimensionDefinitions = Readonly<Record<string, Dimension>>

export function defineDimensions<const D extends DimensionDefinitions>(definitions: D): D {
  const token = /^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*$/
  const invalid = (name: string): never => { throw new DocsError("DOCS_PROJECT_INVALID", "Invalid dimension definition.", { field: "dimensions." + name }) }
  if (!definitions || typeof definitions !== "object" || Array.isArray(definitions)) invalid("")
  for (const [name, axis] of Object.entries(definitions)) {
    if (!/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(name) || !axis || typeof axis !== "object" || Array.isArray(axis)
      || Object.keys(axis).some(key => !["values", "default", "fallback", "label"].includes(key))) invalid(name)
    if (axis.values !== undefined && (!Array.isArray(axis.values) || !axis.values.length ||
      axis.values.some(value => typeof value !== "string" || !token.test(value)) || new Set(axis.values).size !== axis.values.length)) invalid(name)
    if (axis.label !== undefined && (typeof axis.label !== "string" || !axis.label.trim())) invalid(name)
    for (const value of [axis.default, axis.fallback])
      if (value !== undefined && (typeof value !== "string" || !token.test(value) || axis.values && !axis.values.includes(value))) invalid(name)
  }
  return definitions
}
