import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import {
  islandsRules,
  islandsStyleBoundary,
  siteThemeScope,
  themeScopeEnd,
  withoutThemeScope,
} from "./islands-style.js"
import { compileGeneratedStyle } from "./style-graph.js"
import { resolveTheme, type ResolvedTheme } from "@docs-sdk-dev/core/theme"
import type { SiteStyleFeature } from "@docs-sdk-dev/node/internal/site-build"

/** The standalone Site owns its document. Host integrations retain the subtree selectors in the source CSS. */
function forWholeDocument(css: string) {
  return withoutThemeScope(css)
    .replaceAll(/:where\(:scope\)\s+(?=[^{\s])/g, "")
    .replaceAll(":where(:scope)", ":scope")
}

export async function themeStyles(
  theme: ResolvedTheme,
  output: string,
  digest: (value: Uint8Array) => string,
  {
    splitFeatures,
    frameworkShell,
    pruneFonts,
  }: { splitFeatures: boolean; frameworkShell: boolean; pruneFonts: boolean },
) {
  const readAsset = (file: string) =>
    readFile(new URL(`../assets/${file}`, import.meta.url), "utf8")
  const readShared = (file: string) =>
    readFile(new URL(import.meta.resolve("@docs-sdk-dev/web/" + file)))
  const presetStylesheet =
    theme.skin === "default"
      ? readShared("default-theme.css").then((bytes) => forWholeDocument(bytes.toString("utf8")))
      : theme.skin === "fumadocs"
        ? readAsset("fumadocs.css")
        : ""
  const fumadocs = theme.skin === "fumadocs"
  const [
    componentSource,
    sharedControls,
    documentComponents,
    presetSource,
    upstream,
    license,
    codeLines,
  ] = await Promise.all([
    // Site loads this stylesheet with the request widget; direct host imports retain it.
    readShared("site.css").then((bytes) => {
      const source = withoutThemeScope(bytes.toString("utf8"))
        .replace('@import "./api-request.css";', "")
        .replace('@import "./code-lines.css";', "")
      // These fallback tab rules belong to non-default skins, not the default Islands shell.
      return theme.skin === "default"
        ? source.replace(
            /\/\* docs:alternate-skin-tabs \*\/[\s\S]*?\/\* docs:end-alternate-skin-tabs \*\//g,
            "",
          )
        : source
    }),
    readShared("ui-sdk-layout.css").then((bytes) =>
      withoutThemeScope(bytes.toString("utf8")).replace(
        '@import "./ui-sdk-document-components.css";',
        "",
      ),
    ),
    theme.skin === "default"
      ? readShared("internal/ui-sdk-document-components.css").then((bytes) =>
          withoutThemeScope(bytes.toString("utf8")),
        )
      : undefined,
    presetStylesheet,
    fumadocs ? Promise.all([readAsset("fumadocs/lenso.css"), readAsset("fumadocs/theme.css")]) : [],
    fumadocs
      ? Promise.all([readAsset("fumadocs/LENSO-LICENSE"), readAsset("fumadocs/LICENSE")]).then(
          (files) => files.join("\n"),
        )
      : "",
    readShared("internal/code-lines.css").then((bytes) => forWholeDocument(bytes.toString("utf8"))),
  ])
  type Feature =
    | "examples"
    | "media"
    | "article"
    | "callout"
    | "article-controls"
    | "article-tasks"
    | "content-lists"
    | "article-tables"
    | "search-overlay"
    | "dimensions"
    | "dimension-motion"
    | "home"
    | "outline-range"
    | "docked-outline"
    | "chrome-controls"
    | "document-panel"
    | "repository"
    | "presentation"
    | "sidebar-disclosure"
  const sharedFeatures = new Map<Feature, string[]>()
  const islandsFeatures = new Map<Feature, string[]>()
  function split(css: string, collect: Map<Feature, string[]>) {
    if (!splitFeatures || fumadocs) return css
    const marker =
      /\/\* docs:(?:end-)?(?:examples|media|article|callout|article-controls|article-tasks|content-lists|article-tables|search-overlay|dimensions|dimension-motion|home|outline-range|docked-outline|chrome-controls|document-panel|repository|presentation|sidebar-disclosure) \*\//
    const shell = css.replace(
      /\/\* docs:(examples|media|article|callout|article-controls|article-tasks|content-lists|article-tables|search-overlay|dimensions|dimension-motion|home|outline-range|docked-outline|chrome-controls|document-panel|repository|presentation|sidebar-disclosure) \*\/([\s\S]*?)\/\* docs:end-\1 \*\//g,
      (_, feature: Feature, block: string) => {
        if (marker.test(block)) throw new Error("Site feature styles must be separate blocks.")
        const blocks = collect.get(feature) ?? []
        blocks.push(block)
        collect.set(feature, blocks)
        return ""
      },
    )
    if (marker.test(shell)) throw new Error("Site feature styles must have a matching end marker.")
    return shell
  }
  const controls = split(sharedControls, sharedFeatures)
  const components = split(componentSource, sharedFeatures)
  const presetStyles = split(presetSource, sharedFeatures)
  const documentStyles = documentComponents && split(documentComponents, sharedFeatures)
  const tokens = themeTokenStyles(theme)
  const includeIslands =
    !frameworkShell || theme.preset === "default" || theme.preset === "reference"
  const islandReference = theme.referenceStyle === "islands"
  const needsGeist =
    !pruneFonts ||
    !includeIslands ||
    (theme.preset === "reference" && !islandReference) ||
    /\bGeist\b/i.test(tokens)
  const fontFiles = ["Geist", "Geist-Latin", "Geist-Mono", "Geist-Mono-Latin"]
  const fonts =
    theme.skin === "default" && needsGeist
      ? await Promise.all([
          readShared("fonts.css").then((bytes) => bytes.toString("utf8")),
          readShared("fonts/Geist-OFL.txt").then(async (notice) => {
            const file = `Geist-OFL-${digest(notice).slice(0, 12)}.txt`
            await writeFile(join(output, "assets", file), notice)
            return file
          }),
          Promise.all(
            fontFiles.map(async (source) => {
              const font = await readShared(`fonts/${source}.woff2`)
              const file = `${source}-${digest(font).slice(0, 12)}.woff2`
              await writeFile(join(output, "assets", file), font)
              return [source, file] as const
            }),
          ),
        ]).then(([css, noticeFile, files]) => ({
          css: files.reduce(
            (stylesheet, [source, file]) =>
              stylesheet.replace(`./fonts/${source}.woff2`, `./${file}`),
            css,
          ),
          notice: `Geist: SIL Open Font License 1.1, see ./${noticeFile}`,
        }))
      : undefined
  const islandsTheme =
    theme.preset === "default"
      ? theme
      : resolveTheme({ contrast: theme.contrast, density: theme.density })
  const islandsLayout = islandsTheme.light.layout
  const islands =
    includeIslands && theme.skin === "default"
      ? await Promise.all([
          readShared("islands.css"),
          readShared("islands-fonts.css"),
          ...["Inter", "Inter-Tight", "IBM-Plex-Mono"].map(async (name) => {
            const source = `fonts/islands/${name}.woff2`
            const [font, license] = await Promise.all([
              readShared(source),
              readShared(`fonts/islands/${name}-OFL.txt`),
            ])
            const file = `${name}-${digest(font).slice(0, 12)}.woff2`
            const notice = `${name}-OFL-${digest(license).slice(0, 12)}.txt`
            await Promise.all([
              writeFile(join(output, "assets", file), font),
              writeFile(join(output, "assets", notice), license),
            ])
            return { source, file, notice }
          }),
        ]).then(([styles, fontFaces, ...fonts]) => {
          const css = fonts.reduce(
            (current, { source, file }) => current.replace("./" + source, "./" + file),
            fontFaces.toString("utf8"),
          )
          const { mobileBreakpoint: mobile, narrowBreakpoint: narrow } = islandsLayout
          return `/*! ${fonts.map(({ notice }) => "./" + notice).join(", ")} */
${css}
${islandsStyleBoundary(mobile, narrow, frameworkShell)}
${islandsRules(split(styles.toString("utf8"), islandsFeatures), mobile, narrow, frameworkShell)}`
        })
      : undefined
  const notice = fonts?.notice ?? license
  const { mobileBreakpoint, narrowBreakpoint } = theme.light.layout
  const responsive = (rules: string) =>
    rules
      .replaceAll("/* mobile */560px", mobileBreakpoint)
      .replaceAll("/* narrow */900px", narrowBreakpoint)
  const fumadocsScope = (css: string) =>
    siteThemeScope(css.replaceAll(/(?::root|html)?\[data-lenso-docs\]/g, ":scope[data-lenso-docs]"))
  const upstreamStyles = upstream
    .map((source) =>
      source.replace(
        /(@layer lenso-(?:docs|theme) \{)([\s\S]*)(\}\s*)$/,
        (_, open: string, rules: string, close: string) => open + fumadocsScope(rules) + close,
      ),
    )
    .join("\n")
    .replaceAll(
      "48rem <= width < 80rem",
      `width > ${mobileBreakpoint}) and (width <= ${narrowBreakpoint}`,
    )
    .replaceAll(/width (?:>= 48rem|> 43rem)/g, `width > ${mobileBreakpoint}`)
    .replaceAll(/(?:width < 48rem|max-width: 43rem)/g, `width <= ${mobileBreakpoint}`)
    .replaceAll("width >= 80rem", `width > ${narrowBreakpoint}`)
    .replaceAll(/(?:width < 80rem|max-width: 64rem)/g, `width <= ${narrowBreakpoint}`)
  function styles(documentRules = "") {
    const shared = forWholeDocument(controls + components)
    const rules = fumadocs
      ? `@layer shared, lenso-docs, lenso-theme, adapter;
@layer shared { ${siteThemeScope(responsive(shared))} }
${upstreamStyles}
@layer adapter { ${fumadocsScope(responsive(presetStyles))} }`
      : siteThemeScope(responsive(shared + presetStyles + forWholeDocument(documentRules)))
    return `${notice ? `/*!\n${notice}\n*/\n` : ""}@layer ui-sdk, docs.tokens, docs.components;
${fonts?.css ?? ""}
${tokens}
@layer docs.components {
${rules}
}
`
  }
  const features: { feature: SiteStyleFeature | "sidebar-disclosure"; css: string }[] = [
    ...new Set([...sharedFeatures.keys(), ...islandsFeatures.keys()]),
  ].map((feature) => {
    const common = sharedFeatures.get(feature)?.join("\n")
    const scoped = islandsFeatures.get(feature)?.join("\n")
    const css = common
      ? "@layer docs.components {" +
        siteThemeScope(
          forWholeDocument(common)
            .replaceAll("/* mobile */560px", mobileBreakpoint)
            .replaceAll("/* narrow */900px", narrowBreakpoint),
        ) +
        "}"
      : ""
    // Only Classic replaces the article. Islands uses the same reader on both sides of the switcher.
    const boundary =
      feature === "article" &&
      !islandReference &&
      (theme.preset === "reference" || theme.referenceScopes)
        ? themeScopeEnd("[data-reference-grid]")
        : themeScopeEnd()
    const islandsCss = scoped
      ? `@scope (html[data-docs-islands-site]:is([data-docs-preset="default"], [data-docs-preset="reference"]))${boundary} {` +
        islandsRules(
          scoped,
          islandsLayout.mobileBreakpoint,
          islandsLayout.narrowBreakpoint,
          frameworkShell,
        ) +
        "}"
      : ""
    return {
      feature,
      css:
        compileGeneratedStyle(css, { scopedNesting: true }) +
        compileGeneratedStyle(islandsCss, { scopedNesting: true }),
    }
  })
  let sectionStyles = ""
  if (theme.preset === "reference" || theme.referenceScopes) {
    const stylesheet = islandReference ? "internal/reference-islands.css" : "internal/reference.css"
    const source = (await readShared(stylesheet)).toString("utf8")
    // A mixed site also needs the header controls on its guide pages.
    const [header, layout] = source.split("/* docs:reference-layout */")
    if (theme.referenceScopes) sectionStyles = siteThemeScope(header)
    // The standalone catalog uses its own palette and typeface. Keep the native
    // dialog on the Islands tokens even when it mounts inside that header.
    const dialogTokens =
      theme.preset === "reference" && !islandReference
        ? `.ui-search-dialog {
          ${(["elevated", "surface", "muted", "text", "border", "control"] as const)
            .map(
              (key) =>
                `--docs-color-${key}:light-dark(${islandsTheme.light.colors[key]},${islandsTheme.dark.colors[key]});`,
            )
            .join("")}
          --docs-typography-body:${islandsTheme.light.typography.body};
          --docs-shape-panel-radius:${islandsTheme.light.shape.panelRadius};
          --fg:var(--docs-color-text);
          --muted:var(--docs-color-muted);
          font-family:var(--docs-typography-body);
          color:var(--fg);
          letter-spacing:normal;
        }`
        : ""
    const css = (islandReference && !theme.referenceScopes ? header : "") + layout + dialogTokens
    features.push({
      feature: "reference",
      css: compileGeneratedStyle(siteThemeScope(responsive(css)), { scopedNesting: true }),
    })
  }
  const baseDimensions = features.find(({ feature }) => feature === "dimensions")
  const animatedDimensions = features.find(({ feature }) => feature === "dimension-motion")
  if (baseDimensions && animatedDimensions) {
    animatedDimensions.css = baseDimensions.css + animatedDimensions.css
  }
  const outlineRange = features.find(({ feature }) => feature === "outline-range")
  if (animatedDimensions && outlineRange) {
    const css = outlineRange.css + animatedDimensions.css
    features.push({ feature: "dimension-motion-outline", css })
    const article = features.find(({ feature }) => feature === "article")
    if (article)
      features.push({ feature: "article-dimension-motion-outline", css: article.css + css })
  }
  const tables = features.find(({ feature }) => feature === "article-tables")
  const media = features.find(({ feature }) => feature === "media")
  if (tables && media)
    features.push({ feature: "article-tables-media", css: tables.css + "\n" + media.css })
  // Native examples can render any of these parts. Compress their common declarations together.
  if (islandsFeatures.has("article-controls") && islandsFeatures.has("article-tables")) {
    const css = features
      .filter(
        ({ feature }) =>
          feature === "article" || feature === "article-controls" || feature === "article-tables",
      )
      .map(({ css }) => css)
      .join("\n")
    features.push({ feature: "article-rich", css })
    if (media) features.push({ feature: "article-rich-media", css: media.css + "\n" + css })
  }
  return {
    base: styles() + sectionStyles,
    features: features.flatMap(({ feature, css }) =>
      feature === "sidebar-disclosure" ? [] : [{ feature, css }],
    ),
    sidebarDisclosure: features.find(({ feature }) => feature === "sidebar-disclosure")?.css,
    islands,
    documentComponents: documentStyles && styles(documentStyles) + sectionStyles,
    codeLines: "@layer docs.components { " + siteThemeScope(codeLines) + " }",
  }
}
