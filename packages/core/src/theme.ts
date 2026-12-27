import { paletteTokens, type Palette } from "./palette.js"
export { palettes, paletteTokens, type Palette } from "./palette.js"
import { DocsError } from "./model.js"
// The presentation subpath has no runtime dependencies, so theme types check without DOM or Node libraries.
import { presentationItemProblem, type PresentationItems } from "@docs-sdk-dev/reader/presentation"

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
export const themeChromeChoices = {
  header: ["sidebar", "top", "hidden"],
  footer: ["fixed", "scroll", "hidden"],
  mobileFooter: ["fixed", "scroll", "hidden"],
  footerAgentResources: ["on", "off"],
  mobileOutline: ["pinned", "header"],
  sections: ["horizontal", "vertical"],
  titleNavigation: ["on", "off"],
  bottomNavigation: ["on", "off"],
  selectorStyle: ["separate", "group"],
  appearance: ["auto", "outline", "footer", "header", "sidebar", "hidden"],
  search: ["on", "off"],
  headingAnchors: ["on", "off"],
  openAsMarkdown: ["on", "off"],
  scrollToTop: ["auto", "on", "off"],
} as const

export type ChromeRegion =
  "brand" | "primary" | "actions" | "before" | "after" | "article" | "outline" | "outlineActions"
export type ChromeItem = { when?: Readonly<Record<string, string>> } & (
  | {
      dimension: string
      presentation?: "picker" | "links" | "tabs" | "segmented" | "list"
      showSingle?: boolean
      label?: string
    }
  | {
      view: string
      presentation?: "tree" | "picker" | "brand" | "links" | "tabs" | "segmented" | "list"
      label?: string
      depth?: number
    }
  | { href: string; label: string; icon?: string }
  | { action: string }
  | { component: string }
)

function validateComposition(regions: NonNullable<SiteThemeChrome["regions"]>) {
  const root = "site.theme.chrome.regions"
  checkFields(regions, root, [
    "brand",
    "primary",
    "actions",
    "before",
    "after",
    "article",
    "outline",
    "outlineActions",
  ])
  const actions = new Set<string>()
  for (const [region, items] of Object.entries(regions)) {
    if (!Array.isArray(items)) invalid(root + "." + region, "expected an ordered array")
    for (const [index, item] of items.entries()) {
      const field = root + "." + region + "." + index
      checkFields(item, field, [
        "dimension",
        "presentation",
        "showSingle",
        "when",
        "label",
        "view",
        "depth",
        "href",
        "icon",
        "action",
        "component",
      ])
      if (item.when !== undefined) {
        checkFields(item.when, field + ".when", Object.keys(item.when ?? {}))
        for (const [name, value] of Object.entries(item.when))
          if (!name.trim() || typeof value !== "string" || !value.trim())
            invalid(field + ".when", "expected dimension names and values")
      }
      const keys = ["dimension", "view", "href", "action", "component"].filter((k) =>
        Object.hasOwn(item, k),
      )
      if (keys.length !== 1) invalid(field, "expected exactly one source")
      const [key] = keys
      if (region === "outlineActions" && key !== "action" && key !== "href")
        invalid(field, "expected an outline action or link")
      const value: unknown = item[key!]
      if (typeof value !== "string" || !value.trim()) invalid(field, "expected a nonempty name")
      if (item.label !== undefined && typeof item.label !== "string")
        invalid(field, "expected a label")
      if (key === "href") {
        checkFields(item, field, ["when", "href", "label", "icon"])
        if (
          !item.label?.trim() ||
          /[\u0000-\u0020\\]/.test(value) ||
          (/^[^/?#]*:/.test(value) && !/^(https?:|mailto:|tel:)/i.test(value))
        )
          invalid(field, "expected a labeled Web link")
        if (item.icon !== undefined && typeof item.icon !== "string")
          invalid(field, "expected an icon name")
      } else if (key === "action") {
        checkFields(item, field, ["when", "action"])
        if (region === "outlineActions")
          choice(value, ["markdown", "edit", "back-to-top", "copy", "chatgpt", "claude"], field)
        else if (!/^[a-zA-Z][\w.-]*$/.test(value)) invalid(field, "expected an action name")
        if (actions.has(value)) invalid(field, "duplicate action")
        actions.add(value)
      } else if (key === "component") checkFields(item, field, ["when", "component"])
      else if (key === "view") {
        if (item.presentation === "brand" && region !== "brand")
          invalid(field, "a brand switcher belongs in the brand region")
        checkFields(item, field, ["when", "view", "presentation", "label", "depth"])
        if (item.depth !== undefined && (!Number.isSafeInteger(item.depth) || item.depth < 0))
          invalid(field, "expected a nonnegative depth")
        choice(
          item.presentation,
          ["picker", "brand", "links", "tree", "tabs", "segmented", "list"],
          "chrome.regions." + region,
        )
      } else {
        checkFields(item, field, ["when", "dimension", "presentation", "label", "showSingle"])
        if (item.showSingle !== undefined && typeof item.showSingle !== "boolean")
          invalid(field, "expected a boolean")
        choice(
          item.presentation,
          ["picker", "links", "tabs", "segmented", "list"],
          "chrome.regions." + region,
        )
      }
    }
  }
}

export type SiteThemeChrome = {
  [Key in keyof typeof themeChromeChoices]?: (typeof themeChromeChoices)[Key][number]
} & {
  /** Start the tree at the active branch of a named view. */
  tree?: { view: string; depth?: number }
  selectors?: readonly string[]
  regions?: Partial<Record<ChromeRegion, readonly ChromeItem[]>>
  /** Place search filters at the inline start or end by dimension ID. */
  searchFilterPlacement?: Readonly<Record<string, "start" | "end">>
}

export function themeChromeAttributes(chrome: SiteThemeChrome | undefined) {
  return {
    "data-docs-header": chrome?.header,
    "data-docs-footer": chrome?.footer,
    "data-docs-mobile-footer": chrome?.mobileFooter,
    "data-docs-footer-agent-resources": chrome?.footerAgentResources,
    "data-docs-mobile-outline": chrome?.mobileOutline,
    "data-docs-sections": chrome?.header === "top" ? "horizontal" : chrome?.sections,
    "data-docs-title-navigation": chrome?.titleNavigation,
    "data-docs-bottom-navigation": chrome?.bottomNavigation,
    "data-docs-selector-style": chrome?.selectorStyle,
    "data-docs-appearance-placement": chrome?.appearance,
    "data-docs-search-availability": chrome?.search,
    "data-docs-heading-anchors": chrome?.headingAnchors,
    "data-docs-open-as-markdown": chrome?.openAsMarkdown,
    "data-docs-scroll-to-top": chrome?.scrollToTop,
  }
}

export interface ThemeConfig {
  /** Installed package entry for trusted Web builds. */
  module?: string
  /** Optional lazily mounted browser enhancement from an installed package. */
  clientModule?: string
  /** Apply the reference browser to these document scopes and their descendants. */
  referenceScopes?: readonly string[]
  /** Frame shared by the reference browser and its guide pages. Defaults to classic. */
  referenceStyle?: "classic" | "islands"
  /** Automatic guide directory on mixed sites. By default it appears for multiple guides. */
  guideSidebar?: boolean | "auto"
  preset?: string
  skin?: "default" | "fumadocs"
  presets?: readonly ThemePreset[]
  appearance?: Appearance
  density?: Density
  contrast?: Contrast
  tokens?: ThemeTokens
  palette?: Palette
  /** Brand seed in #rrggbb. Explicit color tokens take precedence. */
  accent?: string
  neutral?: string
  chrome?: SiteThemeChrome
  /** Site-wide placement and display of document presentation items such as links and metadata. */
  presentation?: { items?: PresentationItems }
  /** Opt into a directory sidebar or an authored product navigation view. */
  navigationPreset?: "sidebar" | "products"
  /** Load the default theme, replace it, or skip all SDK visual styles with "none". */
  cssMode?: "extend" | "replace-skin" | "replace" | "none"
}
export interface ResolvedTheme {
  preset: string
  referenceScopes?: readonly string[]
  referenceStyle?: ThemeConfig["referenceStyle"]
  guideSidebar?: ThemeConfig["guideSidebar"]
  skin: NonNullable<ThemeConfig["skin"]>
  appearance: Appearance
  density: Density
  contrast: Contrast
  cssMode: NonNullable<ThemeConfig["cssMode"]>
  chrome?: SiteThemeChrome
  presentation?: { items?: PresentationItems }
  navigationPreset?: ThemeConfig["navigationPreset"]
  light: Values
  dark: Values
}

const builtInPresets = new Map<string, ThemeTokens>([
  [
    "reference",
    {
      ...paletteTokens({ palette: "slate" }),
      colors: {
        canvas: { light: "#f5f5f7", dark: "#131416" },
        elevated: { light: "#ffffff", dark: "#1a1b1d" },
        text: { light: "#191a20", dark: "#f4f4f5" },
        muted: { light: "#595c66", dark: "#b4b6c3" },
        border: { light: "#e7e7eb", dark: "#313236" },
        accent: { light: "#355bc4", dark: "#96b4ff" },
      },
      layout: {
        sidebarWidth: "252px",
        outlineWidth: "390px",
        contentWidth: "810px",
        headerHeight: "72px",
        columnGap: "8px",
        mobileBreakpoint: "720px",
        narrowBreakpoint: "960px",
      },
      typography: { titleSize: "32px", sectionSize: "24px", codeSize: "14px" },
      shape: { panelRadius: "18px" },
    },
  ],
  [
    "default",
    {
      ...paletteTokens({ palette: "slate" }),
      typography: {
        body: "DocsInter,Inter,ui-sans-serif,system-ui,sans-serif",
        heading: 'DocsInterTight,"Inter Tight",DocsInter,Inter,ui-sans-serif,system-ui,sans-serif',
        code: '"IBM Plex Mono",ui-monospace,monospace',
        bodyLineHeight: "1.6",
        titleSize: "clamp(36px,3.5vw,44px)",
        titleTracking: "-.035em",
        sectionSize: "26px",
        heading3Size: "19px",
        heading4Size: "15px",
        brandSize: "22px",
        codeSize: "13px",
        leadSize: "16px",
      },
      layout: {
        headerHeight: "64px",
        sidebarWidth: "320px",
        contentWidth: "620px",
        outlineWidth: "320px",
        columnGap: "6px",
        readingMeasure: "620px",
        mobileBreakpoint: "760px",
        narrowBreakpoint: "1120px",
        scrollOffset: "1rem",
      },
      spacing: { pageInset: "24px", sectionGap: "32px", paragraphGap: "12px" },
      shape: { panelRadius: "14px" },
    },
  ],
  [
    "uisdk",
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
    "referenceScopes",
    "referenceStyle",
    "guideSidebar",
    "presets",
    "skin",
    "appearance",
    "density",
    "contrast",
    "tokens",
    "palette",
    "accent",
    "neutral",
    "cssMode",
    "chrome",
    "module",
    "clientModule",
    "navigationPreset",
    "presentation",
  ])
  const presentation = config.presentation
  if (presentation !== undefined) {
    checkFields(presentation, "site.theme.presentation", ["items"])
    const items: unknown = presentation.items
    if (items !== undefined && (!items || typeof items !== "object" || Array.isArray(items)))
      invalid("site.theme.presentation.items", "expected item settings by ID")
    for (const [id, setting] of Object.entries(items ?? {})) {
      const problem = presentationItemProblem(id, setting)
      if (problem) invalid("site.theme.presentation.items." + id, problem)
    }
  }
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
  const { referenceScopes, referenceStyle, guideSidebar } = config
  if (referenceStyle !== undefined) choice(referenceStyle, ["classic", "islands"], "referenceStyle")
  if (guideSidebar !== undefined && guideSidebar !== "auto" && typeof guideSidebar !== "boolean")
    invalid("site.theme.guideSidebar", "expected true, false or auto")
  if (
    referenceScopes !== undefined &&
    (!Array.isArray(referenceScopes) ||
      !referenceScopes.length ||
      referenceScopes.some(
        (scope) =>
          typeof scope !== "string" ||
          scope.split("/").some((part: string) => !part.trim() || part === "." || part === ".."),
      ))
  )
    invalid("site.theme.referenceScopes", "expected nonempty document scope paths")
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
  if (preset === "reference" && referenceScopes)
    invalid(
      "site.theme.referenceScopes",
      "use the reference preset for all pages or referenceScopes for selected scopes",
    )
  if ((preset === "reference" || referenceScopes) && config.skin === "fumadocs")
    invalid("site.theme.skin", "the reference browser uses the default skin")
  if (!builtInPresets.has(preset) && !presets.has(preset))
    invalid("site.theme.preset", "unknown preset " + String(preset))
  const density = choice(config.density, ["comfortable", "compact"], "density")
  const contrast = choice(config.contrast, ["standard", "increased"], "contrast")
  validateTokens(themeTokens, "theme.tokens")
  validateTokens(config.tokens, "site.theme.tokens")
  const layers: (ThemeTokens | undefined)[] = [
    builtInPresets.get(preset === "reference" && referenceStyle === "islands" ? "default" : preset),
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
    presets.get(preset),
    preset === "uisdk" ? undefined : themeTokens,
    paletteTokens(config),
    contrast === "increased"
      ? {
          colors: {
            muted: { light: "#333333", dark: "#dddddd" },
            border: { light: "#707070", dark: "#999999" },
          },
        }
      : undefined,
    config.tokens,
  ]
  function resolve(scheme: Scheme): Values {
    const values = Object.fromEntries(
      Object.entries(schema).map(([domain, entries]) => [
        domain,
        Object.fromEntries(
          // Each domain maps names to tokens, which a union of domains does not expose to Object.entries.
          Object.entries(entries as Record<string, Token<Kind>>).map(([key, spec]) => {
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
  const chrome = config.chrome
  if (chrome !== undefined) {
    checkFields(chrome, "site.theme.chrome", [
      ...Object.keys(themeChromeChoices),
      "tree",
      "selectors",
      "regions",
      "searchFilterPlacement",
    ])
    if (chrome.tree !== undefined) {
      checkFields(chrome.tree, "site.theme.chrome.tree", ["view", "depth"])
      validateComposition({ before: [{ ...chrome.tree, presentation: "tree" }] })
    }
    if (chrome.regions !== undefined) validateComposition(chrome.regions)
    if (
      chrome.selectors !== undefined &&
      (!Array.isArray(chrome.selectors) ||
        chrome.selectors.some((name) => typeof name !== "string" || !name.trim()) ||
        new Set(chrome.selectors).size !== chrome.selectors.length)
    )
      invalid("site.theme.chrome.selectors", "expected unique dimension names")
    const placement = chrome.searchFilterPlacement
    if (placement !== undefined) {
      checkFields(
        placement,
        "site.theme.chrome.searchFilterPlacement",
        Object.keys(placement ?? {}),
      )
      for (const [key, edge] of Object.entries(placement))
        choice(edge, ["start", "end"], "chrome.searchFilterPlacement." + key)
    }
    for (const [key, choices] of Object.entries(themeChromeChoices)) {
      const value = chrome[key as keyof typeof themeChromeChoices]
      if (value !== undefined) choice(value, choices, "chrome." + key)
    }
  }
  return {
    preset,
    ...(referenceScopes && { referenceScopes }),
    ...(referenceStyle && { referenceStyle }),
    ...(guideSidebar !== undefined && { guideSidebar }),
    skin: choice(config.skin, ["default", "fumadocs"], "skin"),
    density,
    contrast,
    appearance: choice(config.appearance, ["system", "light", "dark"], "appearance"),
    ...(chrome && { chrome }),
    ...(presentation?.items && { presentation: { items: presentation.items } }),
    ...(config.navigationPreset !== undefined && {
      navigationPreset: choice(
        config.navigationPreset,
        ["sidebar", "products"] as const,
        "navigationPreset",
      ),
    }),
    cssMode: choice(config.cssMode, ["extend", "replace-skin", "replace", "none"], "cssMode"),
    light: resolve("light"),
    dark: resolve("dark"),
  }
}
