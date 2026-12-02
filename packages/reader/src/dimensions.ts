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

type Choices = Readonly<Record<string, string>>
export interface ContextPolicy {
  dimensions: DimensionDefinitions
  /** Declaring profiles limits the combinations of their axes to the listed alternatives. */
  profiles?: Readonly<Record<string, Choices>>
  compatibility?: readonly { when: Choices; allow: Readonly<Record<string, readonly string[]>> }[]
}

export function validateContext(policy: ContextPolicy, selection: Choices) {
  const reasons: { key: string; value: string; reason: "value" | "compatibility" | "profile" }[] = []
  for (const [key, value] of Object.entries(selection)) {
    const axis = Object.hasOwn(policy.dimensions, key) && policy.dimensions[key]
    if (axis && axis.values && !axis.values.includes(value)) reasons.push({ key, value, reason: "value" })
  }
  for (const rule of policy.compatibility ?? []) {
    if (!Object.entries(rule.when).every(([key, value]) => Object.hasOwn(selection, key) && selection[key] === value)) continue
    for (const [key, values] of Object.entries(rule.allow)) {
      if (Object.hasOwn(selection, key) && !values.includes(selection[key]!)) reasons.push({ key, value: selection[key]!, reason: "compatibility" })
    }
  }
  const profiles = Object.values(policy.profiles ?? {})
  if (profiles.length && !profiles.some(profile => Object.entries(profile).every(([key, value]) => !Object.hasOwn(selection, key) || selection[key] === value))) {
    for (const [key, value] of Object.entries(selection))
      if (profiles.some(profile => Object.hasOwn(profile, key))) reasons.push({ key, value, reason: "profile" })
  }
  return { valid: !reasons.length, reasons }
}

/** Choices consistent with selections on the other axes. Never enumerate a product of dimensions. */
export function availableContextValues(policy: ContextPolicy, key: string, selection: Choices) {
  if (!Object.hasOwn(policy.dimensions, key)) return []
  const candidates = policy.dimensions[key]!.values ?? [...new Set(Object.values(policy.profiles ?? {}).flatMap(profile =>
    Object.hasOwn(profile, key) ? [profile[key]!] : []))].sort()
  return candidates.filter(value => validateContext(policy, { ...selection, [key]: value }).valid)
}
