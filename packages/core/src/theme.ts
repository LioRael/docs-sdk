import { DocsError } from "./model.js"

type Kind =
  | "color"
  | "length"
  | "font"
  | "ratio"
  | "weight"
  | "duration"
  | "easing"
  | "breakpoint"
  | "tracking"
  | "elevation"
  | "syntax"
  | "visibility"
  | "fluidSize"
interface Token<K extends Kind = Kind> {
  kind: K
  light: string
  dark: string
}
const token = <K extends Kind>(kind: K, light: string, dark = light): Token<K> => ({
  kind,
  light,
  dark,
})
const color = (light: string, dark: string) => token("color", light, dark)
const length = (value: string) => token("length", value)

const schema = {
  colors: {
    canvas: color("#fcfcfc", "#141414"),
    surface: color("#f3f3f3", "#212121"),
    elevated: color("#fcfcfc", "#141414"),
    text: color("#171717", "#f4f4f4"),
    muted: color("#5d5d5d", "#b7b7b7"),
    border: color("#e5e5e5", "#353535"),
    focus: color("#204fd6", "#a8bbff"),
    selection: color("Highlight", "Highlight"),
    selectionText: color("HighlightText", "HighlightText"),
    success: color("#24663b", "#99dca9"),
    warning: color("#805300", "#f4cd80"),
    danger: color("#9d2828", "#ffabab"),
    info: color("#204fd6", "#a8bbff"),
    control: color("#8a8a8a", "#707070"),
    accent: color("#204fd6", "#a8bbff"),
    onAccent: color("#ffffff", "#111a33"),
  },
  typography: {
    body: token("font", "system-ui,sans-serif"),
    heading: token("font", "inherit"),
    code: token("font", "monospace"),
    bodySize: length("15px"),
    bodyLineHeight: token("ratio", "1.65"),
    labelWeight: token("weight", "650"),
    captionSize: length("12px"),
    smallSize: length("13px"),
    controlSize: length("14px"),
    inputSize: length("16px"),
    brandSize: length("17px"),
    codeSize: length(".89em"),
    leadSize: length("1.2rem"),
    titleSize: token("fluidSize", "clamp(2rem,5vw,3.1rem)"),
    displaySize: token("fluidSize", "clamp(2.6rem,6vw,4rem)"),
    mobileDisplaySize: length("2.4rem"),
    sectionSize: length("1.4rem"),
    heading3Size: length("1.17em"),
    heading4Size: length("1em"),
    heading5Size: length(".83em"),
    heading6Size: length(".67em"),
    titleTracking: token("tracking", "-.055em"),
  },
  layout: {
    contentWidth: length("760px"),
    sidebarWidth: length("220px"),
    outlineWidth: length("180px"),
    headerHeight: length("64px"),
    columnGap: length("3rem"),
    readingMeasure: length("38rem"),
    scrollOffset: length("1rem"),
    stickyOffset: length("0px"),
    mobileBreakpoint: token("breakpoint", "560px"),
    narrowBreakpoint: token("breakpoint", "900px"),
  },
  spacing: {
    pageInset: length("2rem"),
    paragraphGap: length("1em"),
    sectionGap: length("2rem"),
    navigationInset: length(".22rem"),
    codeInset: length("1rem"),
  },
  shape: {
    panelRadius: length("8px"),
    dividerWidth: length("1px"),
    elevation: token("elevation", "raised"),
  },
  code: {
    syntax: token("syntax", "github"),
    lineNumbers: token("visibility", "hidden"),
    background: color("#f3f3f3", "#212121"),
    border: color("#e5e5e5", "#353535"),
    header: color("#fcfcfc", "#141414"),
  },
  motion: { duration: token("duration", "150ms"), easing: token("easing", "ease") },
}
type Schema = typeof schema
type Scheme = "light" | "dark"
export type Appearance = Scheme | "system"
export type Density = "comfortable" | "compact"
export type Contrast = "standard" | "increased"
export type SyntaxPalette = "github" | "github-high-contrast" | "ayu"
type Scalar<T> =
  T extends Token<"syntax">
    ? SyntaxPalette
    : T extends Token<"visibility">
      ? "visible" | "hidden"
      : string
type Values = { [D in keyof Schema]: { [K in keyof Schema[D]]: Scalar<Schema[D][K]> } }
type Override<T> =
  T extends Token<"color" | "syntax">
    ? Scalar<T> | Partial<Record<Scheme, Scalar<T>>>
    : T extends Token<"elevation">
      ? "flat" | "raised"
      : T extends Token<"easing">
        ? "ease" | "linear" | "ease-in" | "ease-out" | "ease-in-out"
        : Scalar<T>
export type ThemeTokens = {
  [D in keyof Schema]?: { [K in keyof Schema[D]]?: Override<Schema[D][K]> }
}
export interface ThemePreset {
  id: string
  title: string
  tokens?: ThemeTokens
}
export interface ThemeConfig {
  /** Installed package entry for trusted Web builds. */
  module?: string
  /** Optional lazily mounted browser enhancement from an installed package. */
  clientModule?: string
  preset?: string
  skin?: "default" | "fumadocs"
  presets?: readonly ThemePreset[]
  appearance?: Appearance
  density?: Density
  contrast?: Contrast
  tokens?: ThemeTokens
  /** Keep the built-in skin, replace only the skin, or supply all styles including tokens. */
  cssMode?: "extend" | "replace-skin" | "replace"
}
export interface ResolvedTheme {
  preset: string
  skin: NonNullable<ThemeConfig["skin"]>
  appearance: Appearance
  density: Density
  contrast: Contrast
  cssMode: NonNullable<ThemeConfig["cssMode"]>
  light: Values
  dark: Values
}

const builtInPresets = new Map<string, ThemeTokens>([
  [
    "default",
    {
      colors: {
        canvas: { light: "#f6f6f6", dark: "#111111" },
        surface: { light: "#ececec", dark: "#202020" },
        elevated: { light: "#ffffff", dark: "#171717" },
        text: { light: "#0a0a0a", dark: "#fafafa" },
        muted: { light: "#595959", dark: "#a3a3a3" },
        border: { light: "#e5e5e5", dark: "#282828" },
        accent: { light: "#0a0a0a", dark: "#fafafa" },
        onAccent: { light: "#ffffff", dark: "#111111" },
      },
      typography: {
        body: 'Geist,"Geist Fallback",ui-sans-serif,system-ui,sans-serif',
        code: 'Geist Mono,"Geist Mono Fallback",ui-monospace,monospace',
        brandSize: "20px",
        codeSize: "13px",
        titleSize: "28px",
        titleTracking: "-.02em",
        sectionSize: "18px",
        heading3Size: "1em",
        leadSize: "1rem",
      },
      layout: {
        headerHeight: "70px",
        sidebarWidth: "256px",
        contentWidth: "592px",
        outlineWidth: "252px",
        columnGap: "0px",
        mobileBreakpoint: "1023px",
        narrowBreakpoint: "1279px",
        scrollOffset: "1.5rem",
      },
      spacing: {
        pageInset: "40px",
        sectionGap: "3.5rem",
        navigationInset: ".1875rem",
        paragraphGap: "16px",
        codeInset: "16px",
      },
      shape: { panelRadius: "0px" },
      code: {
        lineNumbers: "visible",
        background: { light: "#ffffff", dark: "#181818" },
        border: { light: "#d2d2d2", dark: "#2e2e2e" },
        header: { light: "#ffffff", dark: "#181818" },
      },
    },
  ],
  [
    "fumadocs",
    {
      colors: {
        canvas: { light: "#f5f5f5", dark: "#121212" },
        surface: { light: "#f1f1f1", dark: "#191919" },
        elevated: { light: "#fafafa", dark: "#1e1e1e" },
        text: { light: "#0a0a0a", dark: "#ebebeb" },
        muted: { light: "#636363", dark: "#b8b8b8cc" },
        border: { light: "#cccccc80", dark: "#66666633" },
        accent: { light: "#171717", dark: "#fafafa" },
        onAccent: { light: "#fafafa", dark: "#171717" },
      },
      typography: {
        titleSize: "1.75rem",
        titleTracking: "0",
        sectionSize: "1.5rem",
        heading3Size: "1.25rem",
        bodySize: "16px",
        bodyLineHeight: "1.6",
        smallSize: "14px",
        brandSize: "15px",
        leadSize: "1.125rem",
      },
      layout: {
        headerHeight: "56px",
        sidebarWidth: "268px",
        contentWidth: "900px",
        outlineWidth: "268px",
        columnGap: "0px",
        mobileBreakpoint: "767px",
        narrowBreakpoint: "1279px",
        scrollOffset: "3.75rem",
      },
      spacing: { paragraphGap: "1.25rem", sectionGap: "3rem", navigationInset: ".5rem" },
      code: { background: { light: "#f1f1f1", dark: "#191919" } },
    },
  ],
])

function invalid(field: string, message: string): never {
  throw new DocsError("DOCS_SITE_INVALID", field + ": " + message, { field })
}
function checkFields(value: unknown, field: string, keys: readonly string[]) {
  if (
    !value ||
    typeof value !== "object" ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(value))
  )
    invalid(field, "expected a plain object")
  for (const key of Object.keys(value))
    if (!keys.includes(key)) invalid(field + "." + key, "unknown field")
}
function choice<T extends string>(value: T | undefined, values: readonly T[], field: string): T {
  if (value === undefined) return values[0]!
  if (!values.includes(value)) invalid("site.theme." + field, "expected " + values.join(" or "))
  return value
}

const dimension = String.raw`(?:0|(?:\d+(?:\.\d+)?|\.\d+)(?:px|rem|em|ch|%|vw|vh))`
const formats: Record<Kind, RegExp> = {
  color: /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i,
  length: new RegExp(`^${dimension}$`),
  fluidSize: new RegExp(
    String.raw`^(?:${dimension}|clamp\(\s*${dimension}\s*,\s*${dimension}\s*,\s*${dimension}\s*\))$`,
  ),
  syntax: /^(?:github|github-high-contrast|ayu)$/,
  visibility: /^(?:visible|hidden)$/,
  breakpoint: /^[1-9]\d{0,4}px$/,
  tracking: /^(?:0|-?(?:\d+(?:\.\d+)?|\.\d+)(?:em|px))$/,
  elevation: /^(?:flat|raised)$/,
  font: /^(?:"[\p{L}\p{N}_ -]+"|'[\p{L}\p{N}_ -]+'|[\p{L}\p{N}_-]+(?: [\p{L}\p{N}_-]+)*)(?:,\s*(?:"[\p{L}\p{N}_ -]+"|'[\p{L}\p{N}_ -]+'|[\p{L}\p{N}_-]+(?: [\p{L}\p{N}_-]+)*))*$/u,
  ratio: /^(?:[1-9]\d*(?:\.\d+)?|0?\.\d*[1-9]\d*)$/,
  weight: /^(?:[1-9]\d{0,2}|1000)$/,
  duration: /^(?:\d+(?:\.\d+)?|\.\d+)(?:ms|s)$/,
  easing: /^(?:linear|ease|ease-in|ease-out|ease-in-out)$/,
}
function validateTokens(tokens: ThemeTokens | undefined, field: string) {
  if (tokens === undefined) return
  checkFields(tokens, field, Object.keys(schema))
  for (const domain of Object.keys(tokens) as (keyof Schema)[]) {
    const entries = tokens[domain]
    const path = field + "." + domain
    checkFields(entries, path, Object.keys(schema[domain]))
    for (const [key, value] of Object.entries(entries!)) {
      const { kind } = (schema[domain] as Record<string, Token>)[key]!
      const check = (v: unknown, name: string) => {
        if (
          (key === "selection" && v === "Highlight") ||
          (key === "selectionText" && v === "HighlightText")
        )
          return
        if (typeof v !== "string" || !formats[kind].test(v))
          invalid(name, "expected " + (kind === "color" ? "a hex color" : kind))
      }
      if ((kind === "color" || kind === "syntax") && typeof value !== "string") {
        checkFields(value, path + "." + key, ["light", "dark"])
        for (const [scheme, v] of Object.entries(value)) check(v, path + "." + key + "." + scheme)
      } else check(value, path + "." + key)
    }
  }
}
export function defineTokens(preset: ThemePreset): ThemePreset {
  checkFields(preset, "site.theme.presets[]", ["id", "title", "tokens"])
  if (
    typeof preset.id !== "string" ||
    !/^[a-z][a-z0-9-]*$/.test(preset.id) ||
    preset.id === "default"
  )
    invalid("site.theme.presets[].id", "expected a lowercase preset ID other than default")
  if (typeof preset.title !== "string" || !preset.title.trim())
    invalid("site.theme.presets[].title", "expected a title")
  validateTokens(preset.tokens, "site.theme.presets." + preset.id + ".tokens")
  return preset
}

export function resolveTheme(config: ThemeConfig = {}, themeTokens?: ThemeTokens): ResolvedTheme {
  checkFields(config, "site.theme", [
    "preset",
    "presets",
    "skin",
    "appearance",
    "density",
    "contrast",
    "tokens",
    "cssMode",
    "module",
    "clientModule",
  ])
  for (const field of ["module", "clientModule"] as const) {
    const entry = config[field]
    if (
      entry !== undefined &&
      (typeof entry !== "string" ||
        !/^(?:@[a-z0-9_~-][a-z0-9._~-]*\/)?[a-z0-9_~-][a-z0-9._~-]*(?:\/[a-z0-9_~-][a-z0-9._~-]*)*$/i.test(
          entry,
        ) ||
        entry.split("/").includes("node_modules"))
    )
      invalid("site.theme." + field, "expected an installed package name or public package subpath")
  }
  const presets = new Map<string, ThemeTokens | undefined>()
  if (config.presets !== undefined && !Array.isArray(config.presets))
    invalid("site.theme.presets", "expected an array")
  for (const entry of config.presets ?? []) {
    const preset = defineTokens(entry)
    if (presets.has(preset.id) || builtInPresets.has(preset.id))
      invalid("site.theme.presets", "duplicate preset " + preset.id)
    presets.set(preset.id, preset.tokens)
  }
  const preset = config.preset === undefined ? "default" : config.preset
  if (!builtInPresets.has(preset) && !presets.has(preset))
    invalid("site.theme.preset", "unknown preset " + String(preset))
  const density = choice(config.density, ["comfortable", "compact"], "density")
  const contrast = choice(config.contrast, ["standard", "increased"], "contrast")
  validateTokens(themeTokens, "theme.tokens")
  validateTokens(config.tokens, "site.theme.tokens")
  const layers: (ThemeTokens | undefined)[] = [
    builtInPresets.get(preset),
    density === "compact"
      ? {
          spacing: {
            pageInset: "1.25rem",
            sectionGap: "1.4rem",
            navigationInset: ".12rem",
            codeInset: ".75rem",
          },
        }
      : undefined,
    contrast === "increased"
      ? {
          colors: {
            muted: { light: "#333333", dark: "#dddddd" },
            border: { light: "#707070", dark: "#999999" },
          },
        }
      : undefined,
    presets.get(preset),
    themeTokens,
    config.tokens,
  ]
  function resolve(scheme: Scheme): Values {
    const values = Object.fromEntries(
      Object.entries(schema).map(([domain, entries]) => [
        domain,
        Object.fromEntries(
          Object.entries(entries).map(([key, spec]) => {
            let value = spec[scheme]
            for (const layer of layers) {
              const group = layer?.[domain as keyof Schema] as
                Record<string, string | Partial<Record<Scheme, string>>> | undefined
              const override = group?.[key]
              value = (typeof override === "string" ? override : override?.[scheme]) ?? value
            }
            return [key, value]
          }),
        ),
      ]),
    ) as Values
    if (parseInt(values.layout.mobileBreakpoint) >= parseInt(values.layout.narrowBreakpoint))
      invalid("site.theme.tokens.layout.mobileBreakpoint", "must be smaller than narrowBreakpoint")
    return values
  }
  return {
    preset,
    skin: choice(config.skin, ["default", "fumadocs"], "skin"),
    density,
    contrast,
    appearance: choice(config.appearance, ["system", "light", "dark"], "appearance"),
    cssMode: choice(config.cssMode, ["extend", "replace-skin", "replace"], "cssMode"),
    light: resolve("light"),
    dark: resolve("dark"),
  }
}
