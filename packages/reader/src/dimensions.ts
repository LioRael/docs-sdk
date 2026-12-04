import { DocsError } from "./model.js"
import { validPersistencePolicy, type PublishedPersistencePolicy } from "./persistence.js"

export type ReadingPreferences = Readonly<
  Record<string, { values: readonly string[]; default?: string }>
>

/** Declare reading choices separately from edition identities and routes. */
export function defineContext<const Policy extends ReadingPreferences>(policy: Policy): Policy {
  if (!policy || typeof policy !== "object" || Array.isArray(policy))
    throw new DocsError("DOCS_CONTEXT_INVALID", "Expected named reading choices.")
  for (const [name, choice] of Object.entries(policy)) {
    if (!/^[A-Za-z][A-Za-z0-9._-]*$/.test(name)) invalidReadingChoice(name)
    validateReadingChoice(name, choice)
  }
  return policy
}

function invalidReadingChoice(name: string): never {
  throw new DocsError(
    "DOCS_CONTEXT_INVALID",
    "Expected distinct reading choices and a supported default.",
    {
      field: name,
    },
  )
}

function validateReadingChoice(
  name: string,
  choice: { values?: readonly string[]; default?: string },
) {
  if (
    !choice ||
    !Array.isArray(choice.values) ||
    !choice.values.length ||
    choice.values.some((value) => typeof value !== "string" || !value.length) ||
    new Set(choice.values).size !== choice.values.length ||
    (choice.default !== undefined && !choice.values.includes(choice.default)) ||
    (name === "packageManager" &&
      choice.values.some((value) => !["npm", "pnpm", "yarn", "bun"].includes(value)))
  )
    invalidReadingChoice(name)
}

const editionValue = /^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*$/

export type DimensionRole = "locale"

export interface Dimension {
  /** Semantic meaning of this edition dimension. The name locale implies this role. */
  role?: DimensionRole
  /** Omitted for existing edition definitions. Reading preferences do not create routes. */
  kind?: "edition" | "preference"
  /** Omit to discover the distinct values published for a document. */
  values?: readonly string[]
  default?: string
  fallback?: string
  /** Track each edition on this axis against the specified source value. */
  derivation?: { from: string; track?: "revision" | "authored" }
  persistence?: PublishedPersistencePolicy
  /** Explicitly disable URL synchronization for a reading choice. */
  url?: boolean
  /** Explicit Context binding published by the authoring contract. */
  contextKey?: string
  presentation?: {
    regions: readonly string[]
    /** Visibility may depend on the active navigation placement. */
    products?: readonly string[]
    /** Display text keyed by the published value. */
    valueLabels?: Readonly<Record<string, string>>
  }
  label?: string
}
export type DimensionDefinitions = Readonly<Record<string, Dimension>>
/** Find the edition dimension that carries locale semantics, including older publications. */
export function localeDimension(policy?: { axes?: DimensionDefinitions }): string {
  for (const [name, axis] of Object.entries(policy?.axes ?? {}))
    if (axis.role === "locale") return name
  return "locale"
}

/** Author-side selection with completion for the names and literal values in defineDimensions. */
export type DimensionSelection<D extends DimensionDefinitions> = {
  [Name in keyof D]?: D[Name] extends { values: readonly (infer Value extends string)[] }
    ? Value
    : string
}

export function defineDimensions<const D extends DimensionDefinitions>(definitions: D): D {
  validatePublishedDimensions(definitions)
  let assignedLocale: string | undefined
  for (const [name, axis] of Object.entries(definitions)) {
    if (
      Object.keys(axis).some(
        (key) =>
          ![
            "values",
            "default",
            "fallback",
            "label",
            "kind",
            "role",
            "persistence",
            "url",
            "contextKey",
            "presentation",
            "derivation",
          ].includes(key),
      ) ||
      (axis.role !== undefined &&
        (axis.role !== "locale" || axis.kind === "preference" || name === "version")) ||
      (axis.persistence !== undefined && !validPersistencePolicy(axis.persistence, true)) ||
      (axis.url !== undefined && typeof axis.url !== "boolean") ||
      (axis.contextKey !== undefined &&
        (axis.kind !== "preference" ||
          typeof axis.contextKey !== "string" ||
          !axis.contextKey.trim()))
    )
      invalidDimension(name)
    if (
      axis.presentation !== undefined &&
      (!axis.presentation ||
        !Array.isArray(axis.presentation.regions) ||
        axis.presentation.regions.some((region) => typeof region !== "string" || !region.trim()) ||
        (axis.presentation.products !== undefined &&
          (!Array.isArray(axis.presentation.products) ||
            axis.presentation.products.some((id) => typeof id !== "string" || !id.trim()))) ||
        (axis.presentation.valueLabels !== undefined &&
          (!axis.presentation.valueLabels ||
            typeof axis.presentation.valueLabels !== "object" ||
            Array.isArray(axis.presentation.valueLabels) ||
            Object.entries(axis.presentation.valueLabels).some(
              ([value, label]) =>
                !axis.values?.includes(value) || typeof label !== "string" || !label.trim(),
            ))))
    )
      invalidDimension(name)
    const derivation = axis.derivation
    if (
      derivation !== undefined &&
      (axis.kind === "preference" ||
        !derivation ||
        typeof derivation !== "object" ||
        Array.isArray(derivation) ||
        Object.keys(derivation).some((key) => key !== "from" && key !== "track") ||
        typeof derivation.from !== "string" ||
        !editionValue.test(derivation.from) ||
        (axis.values !== undefined && !axis.values.includes(derivation.from)) ||
        (derivation.track !== undefined &&
          derivation.track !== "revision" &&
          derivation.track !== "authored"))
    )
      invalidDimension(name)
    if (axis.label !== undefined && (typeof axis.label !== "string" || !axis.label.trim()))
      invalidDimension(name)
    if (axis.role === "locale" || (name === "locale" && axis.kind !== "preference")) {
      if (assignedLocale)
        throw new DocsError(
          "DOCS_DIMENSION_CONFLICT",
          "Locale role is already assigned to " + assignedLocale + ".",
          {
            field: "dimensions." + name,
          },
        )
      assignedLocale = name
    }
  }
  return definitions
}

function invalidDimension(name: string): never {
  throw new DocsError("DOCS_PROJECT_INVALID", "Invalid dimension definition.", {
    field: "dimensions." + name,
  })
}

/** The edition resolver checks only fields it uses, leaving browser policy validation to its host. */
export function validatePublishedDimensions(definitions: DimensionDefinitions) {
  if (!definitions || typeof definitions !== "object" || Array.isArray(definitions))
    invalidDimension("")
  for (const [name, axis] of Object.entries(definitions)) {
    if (
      !axis ||
      typeof axis !== "object" ||
      Array.isArray(axis) ||
      !(
        axis.kind === "preference" ? /^[A-Za-z][A-Za-z0-9._-]*$/ : /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
      ).test(name) ||
      (axis.kind !== undefined && axis.kind !== "edition" && axis.kind !== "preference") ||
      (axis.kind === "preference" && (axis.values === undefined || axis.fallback !== undefined))
    )
      invalidDimension(name)
    if (axis.kind === "preference") {
      validateReadingChoice(name, axis)
      continue
    }
    if (
      axis.values !== undefined &&
      (!Array.isArray(axis.values) ||
        !axis.values.length ||
        axis.values.some((value) => typeof value !== "string" || !editionValue.test(value)) ||
        new Set(axis.values).size !== axis.values.length)
    )
      invalidDimension(name)

    for (const value of [axis.default, axis.fallback])
      if (
        value !== undefined &&
        (typeof value !== "string" ||
          !editionValue.test(value) ||
          (axis.values && !axis.values.includes(value)))
      )
        invalidDimension(name)
  }
}

type Choices = Readonly<Record<string, string>>
export interface ContextPolicy {
  dimensions: DimensionDefinitions
  /** Declaring profiles limits the combinations of their axes to the listed alternatives. */
  profiles?: Readonly<Record<string, Choices>>
  compatibility?: readonly { when: Choices; allow: Readonly<Record<string, readonly string[]>> }[]
}

export function validateContext(policy: ContextPolicy, selection: Choices) {
  const reasons: { key: string; value: string; reason: "value" | "compatibility" | "profile" }[] =
    []
  for (const [key, value] of Object.entries(selection)) {
    const axis = Object.hasOwn(policy.dimensions, key) && policy.dimensions[key]
    if (axis && axis.values && !axis.values.includes(value))
      reasons.push({ key, value, reason: "value" })
  }
  for (const rule of policy.compatibility ?? []) {
    if (
      !Object.entries(rule.when).every(
        ([key, value]) => Object.hasOwn(selection, key) && selection[key] === value,
      )
    )
      continue
    for (const [key, values] of Object.entries(rule.allow)) {
      if (Object.hasOwn(selection, key) && !values.includes(selection[key]!))
        reasons.push({ key, value: selection[key]!, reason: "compatibility" })
    }
  }
  const profiles = Object.values(policy.profiles ?? {})
  if (
    profiles.length &&
    !profiles.some((profile) =>
      Object.entries(profile).every(
        ([key, value]) => !Object.hasOwn(selection, key) || selection[key] === value,
      ),
    )
  ) {
    for (const [key, value] of Object.entries(selection))
      if (profiles.some((profile) => Object.hasOwn(profile, key)))
        reasons.push({ key, value, reason: "profile" })
  }
  return { valid: !reasons.length, reasons }
}

/** Choices consistent with selections on the other axes. Never enumerate a product of dimensions. */
export function availableContextValues(policy: ContextPolicy, key: string, selection: Choices) {
  if (!Object.hasOwn(policy.dimensions, key)) return []
  const candidates =
    policy.dimensions[key]!.values ??
    [
      ...new Set(
        Object.values(policy.profiles ?? {}).flatMap((profile) =>
          Object.hasOwn(profile, key) ? [profile[key]!] : [],
        ),
      ),
    ].sort()
  return candidates.filter((value) => validateContext(policy, { ...selection, [key]: value }).valid)
}
