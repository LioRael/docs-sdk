import { browserslistToTargets, Features, transform, type Visitor } from "lightningcss"
import type { SiteStyleFeature } from "@docs-sdk-dev/node/internal/site-build"
import { staticChunkClosure, type StaticChunk } from "./chunk-closure.js"

// Match Vite's default browser baseline for SDK-generated CSS.
const targets = browserslistToTargets([
  "chrome 111",
  "edge 111",
  "firefox 114",
  "safari 16.4",
  "ios_saf 16.4",
])

export function compileGeneratedStyle(
  source: string,
  { scopedNesting = false }: { scopedNesting?: boolean } = {},
): string {
  return transform({
    filename: "docs.css",
    code: Buffer.from(source),
    minify: true,
    targets,
    // Browsers that can apply @scope already parse the explicit & nesting syntax.
    exclude: scopedNesting ? Features.Nesting : 0,
  }).code.toString()
}

type StyleSheet = Parameters<NonNullable<Visitor<Record<string, never>>["StyleSheet"]>>[0]
type Rule = StyleSheet["rules"][number]

function readRules(source: string) {
  let rules: readonly Rule[] = []
  transform({
    filename: "renderer.css",
    code: Buffer.from(source),
    visitor: {
      StyleSheet(sheet) {
        rules = sheet.rules
      },
    },
  })
  return rules
}

function ruleIdentity(rule: Rule) {
  return JSON.stringify(rule, (name, value: unknown) => (name === "loc" ? undefined : value))
}

function isLocalStyleRule(rule: Rule): boolean {
  return (
    rule.type === "style" || (rule.type === "media" && rule.value.rules.every(isLocalStyleRule))
  )
}

/** Identify complete SDK rules, including state selectors and nested at-rules. */
export function featureRuleOwners(sources: ReadonlyMap<SiteStyleFeature, string>) {
  const owners = new Map<string, SiteStyleFeature>()
  for (const [feature, source] of sources)
    for (const rule of readRules(compileGeneratedStyle(source))) {
      // Keyframes and other global declarations may serve unrelated selectors.
      if (!isLocalStyleRule(rule)) continue
      const key = ruleIdentity(rule)
      if (!owners.has(key)) owners.set(key, feature)
    }
  return owners
}

export function partitionRendererStylesheet(
  source: string,
  owners: ReadonlyMap<string, SiteStyleFeature>,
): { css: string; feature?: SiteStyleFeature }[] {
  const unsplit = [{ css: source }]
  if (!owners.size || /(?:sourceMappingURL=|@charset\b)/i.test(source)) return unsplit
  let rules: ReturnType<typeof readRules>
  try {
    rules = readRules(source)
  } catch {
    return unsplit
  }
  if (!rules.length || rules.some(({ type }) => type === "namespace" || type === "import"))
    return unsplit
  const lines = [0]
  for (const match of source.matchAll(/\r\n|[\n\r\f]/g)) lines.push(match.index + match[0].length)

  // Slice contiguous source ranges so custom CSS stays byte-identical and retains cascade order.
  const parts: { css: string; feature?: SiteStyleFeature }[] = []
  let start = 0
  let current = owners.get(ruleIdentity(rules[0]!))
  for (const rule of rules.slice(1)) {
    const next = owners.get(ruleIdentity(rule))
    if (next === current) continue
    const loc = "value" in rule && rule.value && "loc" in rule.value && rule.value.loc
    if (!loc || loc.source_index !== 0 || lines[loc.line] === undefined) return unsplit
    const end = lines[loc.line]! + loc.column - 1
    if (end <= start || end >= source.length) return unsplit
    parts.push({ css: source.slice(start, end), feature: current })
    start = end
    current = next
    // A highly interleaved stylesheet is cheaper to reuse as one request.
    if (parts.length >= 4) return unsplit
  }
  parts.push({ css: source.slice(start), feature: current })
  return parts
}

/** Keep the conservative shell CSS behavior for undeclared custom client dependencies. */
export function needsWholeRendererStyles(options: {
  vite?: unknown
  local?: { client?: boolean }
  themeClientPackage?: string
  themePlugins?: readonly { client?: string; clientStyles?: "self-contained" }[]
}) {
  return !!(
    options.vite ||
    options.local?.client ||
    options.themeClientPackage ||
    options.themePlugins?.some(
      ({ client, clientStyles }) => client && clientStyles !== "self-contained",
    )
  )
}

type RendererChunk = StaticChunk & { isEntry?: boolean; dynamicImports?: readonly string[] }

export function rendererStylePlan(
  manifest: Readonly<Record<string, RendererChunk>>,
  nativePages: readonly string[],
  exampleEntries: readonly string[] = [],
  scopedEntries: readonly string[] = [],
) {
  const routes = new Set([...nativePages, ...exampleEntries, ...scopedEntries])
  function styles(entries: readonly string[], excluded: ReadonlySet<string>) {
    // Native views are selected by the compiled document. Other dynamic SSR imports may
    // come from arbitrary theme or extension code, so leave them with the owning entry.
    return staticChunkClosure(entries, manifest, {
      exclude: excluded,
      dynamicImports: (key) => manifest[key]?.dynamicImports,
    }).css
  }
  const shell = styles(
    Object.keys(manifest).filter((key) => manifest[key]!.isEntry),
    routes,
  )
  const shared = new Set(shell)
  const native = Object.fromEntries(
    nativePages.flatMap((entry) => {
      const css = styles([entry], new Set(exampleEntries)).filter((file) => !shared.has(file))
      return css.length ? [[entry, css]] : []
    }),
  )
  const scoped = Object.fromEntries(
    scopedEntries.flatMap((entry) => {
      const css = styles([entry], new Set([...nativePages, ...exampleEntries])).filter(
        (file) => !shared.has(file),
      )
      return css.length ? [[entry, css]] : []
    }),
  )
  return { shell, native, scoped }
}
