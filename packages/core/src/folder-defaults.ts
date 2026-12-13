import {
  all,
  conditionReferences,
  mergePresentationItems,
  pageReference,
  presentationItemProblem,
  type Condition,
  type PresentationItems,
} from "@docs-sdk-dev/reader"
import {
  defineDimensions,
  validateOutlineSetting,
  type OutlineSetting,
  type DimensionDefinitions,
} from "@docs-sdk-dev/reader"
import { accessRules, type AccessRule, type AccessRules } from "./access.js"
import { DocsError, type ContentScope, type Document } from "./model.js"
import type { LocalizedText } from "./navigation.js"
import type { NavigationDefinition } from "./navigation-builder.js"
import type { PageReference } from "./pages.js"

export interface AutomaticPages {
  kind: "auto"
  sort?: "title" | "order" | "path"
}

export interface PagePresentation {
  toc?: boolean
  sidebar?: string | false
  outlineActions?: boolean
  motion?: NonNullable<Document["presentation"]>["motion"]
  /** Presentation items by stable ID. Items merge field by field with inherited settings. */
  items?: PresentationItems
}

/** Merge presentation settings, keeping each inherited item's fields unless the later layer changes them. */
export function mergePagePresentation<T extends { items?: PresentationItems }>(
  parent: T | undefined,
  child: T | undefined,
): T | undefined {
  if (!parent || !child) return child ?? parent
  const items = mergePresentationItems(parent.items, child.items)
  return { ...parent, ...child, ...(items && { items }) }
}

/** Explain an invalid presentation items map, or return undefined. */
export function presentationItemsProblem(items: unknown): string | undefined {
  if (items === undefined) return
  if (!object(items)) return "presentation.items maps item IDs to settings or false."
  for (const [id, setting] of Object.entries(items)) {
    const problem = presentationItemProblem(id, setting)
    if (problem) return problem
  }
}

export function validDocumentMotion(
  value: unknown,
): value is Exclude<PagePresentation["motion"], undefined> {
  const list = (items: unknown, accepts: (item: unknown) => boolean) =>
    Array.isArray(items) &&
    items.length > 0 &&
    new Set(items).size === items.length &&
    items.every(accepts)
  return (
    value === false ||
    (object(value) &&
      Object.keys(value).every((key) => ["on", "sections", "content"].includes(key)) &&
      list(
        value.on,
        (item) => item === "context" || item === "template-navigation" || item === "preview-update",
      ) &&
      (value.sections === undefined || list(value.sections, text)) &&
      (value.content === undefined ||
        list(value.content, (item) => item === "code" || item === "prose" || item === "preview")))
  )
}

export interface FolderDefaults {
  template?: string | null
  when?: Condition
  outline?: OutlineSetting
  dimensions?: Readonly<Record<string, string | null>> | null
  dimensionDefinitions?: DimensionDefinitions | null
  layout?: "home" | "docs" | "full" | null
  presentation?: PagePresentation | null
  theme?: string | null
  context?: { values?: Readonly<Record<string, string | null>>; locked?: readonly string[] } | null
  navigation?: { hidden: boolean } | null
  components?: readonly string[] | null
  references?: readonly (PageReference | string)[] | null
  metadataSchema?: string | null
  access?: AccessRule
}

export type RouteParameterChoice =
  string | { key: string; slug: string; parents?: Readonly<Record<string, string>> }
export type RouteParameterDeclaration =
  | readonly RouteParameterChoice[]
  | { source: string; dimension?: string }
  | { values: readonly RouteParameterChoice[]; dimension: string }
  | { dimension: string }

export interface FolderMetadata {
  title?: LocalizedText
  pages?: readonly (string | AutomaticPages | NavigationDefinition)[]
  defaults?: FolderDefaults
  params?: Readonly<Record<string, RouteParameterDeclaration>>
  routeTuples?: { source: string }
}

export type ScopedDefaultField = keyof FolderDefaults
export interface ScopedDefaultOrigin {
  field: ScopedDefaultField
  source: string
  action: "set" | "merge" | "clear" | "require"
}

export interface ResolvedFolderDefaults {
  values: FolderDefaults
  access: AccessRules
  origins: ScopedDefaultOrigin[]
}

const fields = new Set<ScopedDefaultField>([
  "template",
  "when",
  "outline",
  "dimensions",
  "dimensionDefinitions",
  "layout",
  "presentation",
  "theme",
  "context",
  "navigation",
  "components",
  "references",
  "metadataSchema",
  "access",
])
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value)
const text = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0
const name = /^[A-Za-z][A-Za-z0-9_.-]*$/
const validName = (value: unknown): value is string =>
  text(value) && name.test(value) && !["constructor", "prototype"].includes(value)
const names = (value: unknown) =>
  Array.isArray(value) && value.every(validName) && new Set(value).size === value.length
const choices = (value: unknown) =>
  object(value) &&
  Object.entries(value).every(([key, item]) => validName(key) && (item === null || text(item)))
function invalid(source: string, field: string, message: string): never {
  throw new DocsError("DOCS_PAGE_INVALID", message, { source, field: "defaults." + field })
}

export function validPresentation(setting: unknown): setting is PagePresentation {
  return (
    object(setting) &&
    Object.keys(setting).every((field) =>
      ["toc", "sidebar", "outlineActions", "motion", "items"].includes(field),
    ) &&
    !presentationItemsProblem(setting.items) &&
    (setting.toc === undefined || typeof setting.toc === "boolean") &&
    (setting.sidebar === undefined || setting.sidebar === false || text(setting.sidebar)) &&
    (setting.outlineActions === undefined || typeof setting.outlineActions === "boolean") &&
    (setting.motion === undefined || validDocumentMotion(setting.motion))
  )
}

export function validateFolderDefaults(value: unknown, source: string): FolderDefaults {
  if (!object(value)) invalid(source, "", "Folder defaults must be an object.")
  for (const [field, setting] of Object.entries(value)) {
    if (!fields.has(field as ScopedDefaultField)) invalid(source, field, "Unknown folder default.")
    if (field === "access") {
      accessRules(setting, source)
      continue
    }
    if (field === "when") {
      conditionReferences(
        setting as Condition | undefined,
        (message) => invalid(source, field, message),
        () => {},
      )
      continue
    }
    if (setting === null || setting === undefined) continue
    const valid = (() => {
      switch (field as ScopedDefaultField) {
        case "outline":
          return validateOutlineSetting(setting)
        case "template":
        case "metadataSchema":
          return text(setting)
        case "theme":
          return validName(setting)
        case "layout":
          return ["home", "docs", "full"].includes(setting as string)
        case "presentation": {
          const problem = object(setting) && presentationItemsProblem(setting.items)
          if (problem) invalid(source, field, problem)
          return validPresentation(setting)
        }
        case "dimensions":
          return choices(setting)
        case "dimensionDefinitions":
          if (!object(setting)) return false
          defineDimensions(setting as DimensionDefinitions)
          return true
        case "context":
          return (
            object(setting) &&
            (setting.values === undefined || choices(setting.values)) &&
            (setting.locked === undefined || names(setting.locked)) &&
            Object.keys(setting).every((key) => key === "values" || key === "locked")
          )
        case "navigation":
          return (
            object(setting) &&
            typeof setting.hidden === "boolean" &&
            Object.keys(setting).length === 1
          )
        case "components":
          return names(setting)
        case "references":
          return Array.isArray(setting) && setting.every(pageReference)
        default:
          return false
      }
    })()
    if (!valid) invalid(source, field, "Invalid folder default for " + field + ".")
  }
  return value as FolderDefaults
}

function mergeChoices(
  previous: Readonly<Record<string, string | null>> = {},
  next: Readonly<Record<string, string | null>>,
) {
  return Object.fromEntries(
    Object.entries({ ...previous, ...next }).filter(([, value]) => value !== null),
  )
}

/** Later scopes override ordinary settings. Access rules and inherited context locks always accumulate. */
export function resolveFolderDefaults(
  layers: readonly { source: string; defaults: FolderDefaults }[],
  inherited?: ResolvedFolderDefaults,
): ResolvedFolderDefaults {
  const values = { ...inherited?.values }
  const access = [...(inherited?.access ?? [])]
  const origins = [...(inherited?.origins ?? [])]
  for (const { defaults, source } of layers) {
    for (const field of fields) {
      const setting = defaults[field]
      if (setting === undefined) continue
      let action: ScopedDefaultOrigin["action"] = setting === null ? "clear" : "set"
      switch (field) {
        case "when":
          if (defaults.when !== undefined) {
            values.when =
              values.when === undefined ? defaults.when : all(values.when, defaults.when)
            action = "require"
          }
          break
        case "access":
          access.push(...accessRules(setting, source))
          action = "require"
          break
        case "dimensions":
          values.dimensions =
            defaults.dimensions && mergeChoices(values.dimensions ?? {}, defaults.dimensions)
          if (setting !== null) action = "merge"
          break
        case "dimensionDefinitions":
          values.dimensionDefinitions = defaults.dimensionDefinitions && {
            ...values.dimensionDefinitions,
            ...defaults.dimensionDefinitions,
          }
          if (setting !== null) action = "merge"
          break
        case "presentation":
          values.presentation =
            defaults.presentation &&
            mergePagePresentation(values.presentation ?? undefined, defaults.presentation)
          if (setting !== null) action = "merge"
          break
        case "context": {
          const locked = values.context?.locked ?? []
          const previous = values.context?.values ?? {}
          const next = defaults.context?.values ?? {}
          for (const key of locked)
            if (Object.hasOwn(next, key) && next[key] !== previous[key])
              invalid(
                source,
                field,
                "A child scope cannot override or clear the locked context key " + key + ".",
              )
          const valuesForContext = mergeChoices(
            setting === null
              ? Object.fromEntries(locked.map((key) => [key, previous[key] ?? null]))
              : previous,
            next,
          )
          const locks = [...new Set([...locked, ...(defaults.context?.locked ?? [])])]
          if (locks.some((key) => !Object.hasOwn(valuesForContext, key)))
            invalid(source, field, "Declare a value before locking its context key.")
          values.context = { values: valuesForContext, locked: locks }
          if (setting !== null) action = "merge"
          break
        }
        default:
          Object.assign(values, { [field]: setting })
      }
      origins.push({ field, source, action })
    }
  }
  return { values, access, origins }
}

/** Apply directory metadata to a producer record entering the same document compiler as file-authored pages. */
export function applyFolderDefaults<
  T extends {
    when?: Condition
    inheritedAccess?: AccessRules
    contextScope?: ContentScope
    dimensions?: Record<string, string>
    dimensionDefinitions?: DimensionDefinitions
    navigationHidden?: boolean
    outline?: OutlineSetting
    scopedComponents?: readonly string[]
    metadataSchema?: string
    defaultOrigins?: readonly ScopedDefaultOrigin[]
    meta?: Record<string, unknown>
    references?: Document["references"]
  },
>(record: T, defaults: ResolvedFolderDefaults, source: string, allowTemplate = false): T {
  const outlineOrigin: ScopedDefaultOrigin | undefined =
    record.outline === undefined
      ? undefined
      : {
          field: "outline",
          source,
          action: record.outline === null ? "clear" : "set",
        }
  if (!defaults.origins.length && !outlineOrigin) return record
  const { values, access } = defaults
  const context = record.contextScope
    ? resolveFolderDefaults([{ source, defaults: { context: record.contextScope } }], defaults)
        .values.context
    : values.context
  const meta = {
    ...(allowTemplate && values.template && { template: values.template }),
    ...(values.layout && { layout: values.layout }),
    ...(values.theme && { theme: values.theme }),
    ...record.meta,
  }
  const inheritedPresentation = values.presentation
  if (inheritedPresentation && record.meta?.presentation !== null)
    Object.assign(meta, {
      presentation: mergePagePresentation<PagePresentation>(
        inheritedPresentation,
        object(record.meta?.presentation) ? (record.meta.presentation as PagePresentation) : {},
      ),
    })
  return {
    ...record,
    ...(values.when !== undefined && {
      when: record.when === undefined ? values.when : all(values.when, record.when),
    }),
    ...(record.outline === undefined &&
      values.outline !== undefined && { outline: values.outline }),
    ...(Object.keys(meta).length && { meta }),
    ...(values.dimensions && {
      dimensions: { ...mergeChoices({}, values.dimensions), ...record.dimensions },
    }),
    ...(values.dimensionDefinitions && {
      dimensionDefinitions: { ...values.dimensionDefinitions, ...record.dimensionDefinitions },
    }),
    ...(values.components &&
      record.scopedComponents === undefined && { scopedComponents: values.components }),
    ...(values.metadataSchema &&
      record.metadataSchema === undefined && { metadataSchema: values.metadataSchema }),
    ...(values.navigation &&
      record.navigationHidden === undefined && { navigationHidden: values.navigation.hidden }),
    ...(values.references &&
      record.references === undefined && {
        references: values.references.map((item) => pageReference(item)!),
      }),
    ...(context && {
      contextScope: {
        values: mergeChoices({}, context.values ?? {}),
        locked: context.locked,
      },
    }),
    ...(access.length && { inheritedAccess: [...access, ...(record.inheritedAccess ?? [])] }),
    defaultOrigins: outlineOrigin ? [...defaults.origins, outlineOrigin] : defaults.origins,
  }
}
