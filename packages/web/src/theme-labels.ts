import { englishLabels, type Labels } from "./labels-runtime.js"
import { frenchLabels, simplifiedChineseLabels } from "./labels-translations.js"

export type ThemeLabelOverrides = Readonly<Record<string, Readonly<Record<string, unknown>>>>

export interface ThemeLabelOrigin {
  kind: "builtin" | "extension" | "file" | "config"
  source: string
}

export interface ThemeLabelSource {
  locale: string
  labels: unknown
  origin: ThemeLabelOrigin & { kind: Exclude<ThemeLabelOrigin["kind"], "builtin"> }
}

type Label = keyof Labels
type Origins = Record<Label, ThemeLabelOrigin>
type PartialOrigins = Partial<Origins>

export interface ResolvedThemeLabels {
  labels: Labels
  origins: Readonly<Origins>
}

export interface ThemeLabelCatalog {
  overrides: Record<string, Record<string, string>>
  resolve(locale: string): ResolvedThemeLabels
}
const priorities = { extension: 0, file: 1, config: 2 } as const
const builtIn: Readonly<Record<string, Labels>> = {
  en: englishLabels,
  fr: frenchLabels,
  "zh-CN": simplifiedChineseLabels,
}

export class ThemeLabelError extends Error {
  constructor(
    message: string,
    readonly origin: ThemeLabelOrigin,
    readonly field: string,
  ) {
    super(
      origin.kind === "config" ? `${field} ${message}` : `${origin.source}: ${field} ${message}`,
    )
  }
}

function localeTag(locale: string) {
  if (typeof locale !== "string") return
  try {
    return new Intl.Locale(locale)
  } catch {
    return undefined
  }
}

function placeholders(text: string) {
  return [...new Set(Array.from(text.matchAll(/\{([^{}]+)\}/g), (match) => match[1]!))].sort()
}

const requiredPlaceholders = Object.fromEntries(
  Object.entries(englishLabels).map(([label, text]) => [label, placeholders(text)]),
)

function validate(source: ThemeLabelSource) {
  const { locale, labels, origin } = source
  const tag = localeTag(locale)
  const field = `site.labels.${locale}`
  if (!tag || tag.toString() !== tag.baseName)
    throw new ThemeLabelError("requires a valid BCP 47 locale without extensions.", origin, field)
  if (!labels || typeof labels !== "object" || Array.isArray(labels))
    throw new ThemeLabelError("must be an object of label overrides.", origin, field)
  const values = Object.entries(labels).map(([name, value]) => {
    const labelField = `${field}.${name}`
    if (!Object.hasOwn(englishLabels, name))
      throw new ThemeLabelError("is not a label.", origin, labelField)
    if (typeof value !== "string" || !value.trim())
      throw new ThemeLabelError("must be non-empty text.", origin, labelField)
    const expected = requiredPlaceholders[name]!
    const actual = placeholders(value)
    if (actual.join(" ") !== expected.join(" "))
      throw new ThemeLabelError(
        expected.length
          ? `must use the placeholders ${expected.map((key) => `{${key}}`).join(", ")}.`
          : "does not accept placeholders.",
        origin,
        labelField,
      )
    return [name, value] as const
  })
  return { tag: tag.baseName, values }
}

export function themeLabelSources(
  overrides: ThemeLabelOverrides | undefined,
  source = "docs.config.ts",
): ThemeLabelSource[] {
  if (overrides === undefined) return []
  const origin = { kind: "config", source } as const
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides))
    throw new ThemeLabelError("must be an object of locales.", origin, "site.labels")
  return Object.entries(overrides).map(([locale, labels]) => ({ locale, labels, origin }))
}

/** Validate and merge the sources captured for a project. Each label has one winning source. */
export function compileThemeLabels(sources: readonly ThemeLabelSource[]): ThemeLabelCatalog {
  const overrides = Object.create(null) as Record<string, Record<string, string>>
  const origins = Object.create(null) as Record<string, PartialOrigins>
  const sameTier = new Map<string, ThemeLabelOrigin>()
  for (const source of [...sources].sort(
    (left, right) =>
      priorities[left.origin.kind] - priorities[right.origin.kind] ||
      (left.origin.source < right.origin.source
        ? -1
        : left.origin.source > right.origin.source
          ? 1
          : 0),
  )) {
    const { tag, values } = validate(source)
    const labels = (overrides[tag] ??= {})
    const provenance = (origins[tag] ??= {})
    for (const [key, value] of values) {
      const placement = `${source.origin.kind}/${tag}/${key}`
      const existing = sameTier.get(placement)
      if (existing)
        throw new ThemeLabelError(
          `conflicts with ${existing.source}.`,
          source.origin,
          `site.labels.${tag}.${key}`,
        )
      sameTier.set(placement, source.origin)
      labels[key] = value
      provenance[key as Label] = source.origin
    }
  }
  return {
    overrides,
    resolve(locale: string) {
      const tag = localeTag(locale)
      const language = tag?.language
      const names = [
        ...new Set([language, tag?.script && `${language}-${tag.script}`, tag?.baseName]),
      ].filter((name): name is string => Boolean(name))
      const labels: Labels = { ...englishLabels }
      const provenance = Object.fromEntries(
        Object.keys(englishLabels).map((key) => [key, { kind: "builtin", source: "en" }]),
      ) as Origins
      const pack =
        tag?.language === "zh" && tag.maximize().script === "Hans"
          ? "zh-CN"
          : names.findLast((name) => Object.hasOwn(builtIn, name))
      if (pack && pack !== "en") {
        Object.assign(labels, builtIn[pack])
        for (const key of Object.keys(englishLabels) as Label[])
          provenance[key] = { kind: "builtin", source: pack }
      }
      for (const name of names) {
        Object.assign(labels, overrides[name])
        Object.assign(provenance, origins[name])
      }
      return { labels, origins: provenance }
    },
  }
}

/** Resolve and reuse an active locale within one publication. */
export function createThemeLabelReader(overrides?: ThemeLabelOverrides) {
  const catalog = compileThemeLabels(themeLabelSources(overrides))
  const localized = new Map<string, Labels>()
  return (locale: string): Labels => {
    let labels = localized.get(locale)
    if (!labels) {
      labels = Object.freeze(catalog.resolve(locale).labels)
      localized.set(locale, labels)
    }
    return labels
  }
}

export function resolveThemeLabels(
  locale: string,
  sources: readonly ThemeLabelSource[] = [],
): ResolvedThemeLabels {
  return compileThemeLabels(sources).resolve(locale)
}

export function labelsFor(
  locale: string,
  overrides?: ThemeLabelOverrides,
  defaults?: Labels,
): Labels {
  if (defaults && !overrides) return defaults
  const { labels, origins } = resolveThemeLabels(locale, themeLabelSources(overrides))
  if (!defaults) return labels
  return Object.fromEntries(
    (Object.keys(labels) as Label[]).map((key) => [
      key,
      origins[key].kind === "config" ? labels[key] : defaults[key],
    ]),
  ) as Labels
}
