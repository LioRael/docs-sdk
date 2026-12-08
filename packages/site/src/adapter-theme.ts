import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import type { ResolvedTheme } from "@docs-sdk-dev/core/theme"

/** The standalone Site owns its document. Host integrations retain the subtree selectors in the source CSS. */
function forWholeDocument(css: string) {
  return css
    .replaceAll(/:where\(\[data-docs-theme-scope\],\s*html\[data-docs-preset\]\)\s+(?=[^{\s])/g, "")
    .replaceAll(":where([data-docs-theme-scope], html[data-docs-preset])", ":root")
}

export async function themeStyles(
  theme: ResolvedTheme,
  output: string,
  digest: (value: Uint8Array) => string,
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
    components,
    sharedControls,
    documentComponents,
    presetStyles,
    upstream,
    license,
    codeLines,
  ] = await Promise.all([
    // Site loads this stylesheet with the request widget; direct host imports retain it.
    readShared("site.css").then((bytes) =>
      bytes
        .toString("utf8")
        .replace('@import "./api-request.css";', "")
        .replace('@import "./code-lines.css";', ""),
    ),
    readShared("ui-sdk-layout.css").then((bytes) =>
      bytes.toString("utf8").replace('@import "./ui-sdk-document-components.css";', ""),
    ),
    theme.skin === "default"
      ? readShared("internal/ui-sdk-document-components.css").then((bytes) =>
          bytes.toString("utf8"),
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
  const fontFiles = ["Geist", "Geist-Latin", "Geist-Mono", "Geist-Mono-Latin"]
  const fonts =
    theme.skin === "default"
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
  const notice = fonts?.notice ?? license
  const { mobileBreakpoint, narrowBreakpoint } = theme.light.layout
  const lensoStyles = upstream
    .join("\n")
    .replaceAll(
      "48rem <= width < 80rem",
      `width > ${mobileBreakpoint}) and (width <= ${narrowBreakpoint}`,
    )
    .replaceAll(/width (?:>= 48rem|> 43rem)/g, `width > ${mobileBreakpoint}`)
    .replaceAll(/(?:width < 48rem|max-width: 43rem)/g, `width <= ${mobileBreakpoint}`)
    .replaceAll("width >= 80rem", `width > ${narrowBreakpoint}`)
    .replaceAll(/(?:width < 80rem|max-width: 64rem)/g, `width <= ${narrowBreakpoint}`)
  const tokens = themeTokenStyles(theme)
  function styles(documentRules = "") {
    const shared = forWholeDocument(sharedControls + components)
    const rules = fumadocs
      ? `@layer shared, lenso-docs, lenso-theme, adapter;
@layer shared { ${shared} }
${lensoStyles}
@layer adapter { ${presetStyles} }`
      : shared + presetStyles + forWholeDocument(documentRules)
    const responsive = rules
      .replaceAll("/* mobile */560px", mobileBreakpoint)
      .replaceAll("/* narrow */900px", narrowBreakpoint)
    return `${notice ? `/*!\n${notice}\n*/\n` : ""}@layer docs.tokens, docs.components;
${fonts?.css ?? ""}
${tokens}
@layer docs.components {
${responsive}
}
`
  }
  return {
    base: styles(),
    documentComponents: documentComponents && styles(documentComponents),
    codeLines: "@layer docs.components { " + codeLines + " }",
  }
}
