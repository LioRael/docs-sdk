import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import type { ResolvedTheme } from "@docs-sdk-dev/core/theme"

import type { SiteRenderTheme } from "@docs-sdk-dev/node/internal/web-adapter"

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
    theme.preset === "default"
      ? readShared("default-theme.css").then((bytes) => bytes.toString("utf8"))
      : theme.preset === "fumadocs"
        ? readAsset("fumadocs.css")
        : ""
  const fumadocs = theme.preset === "fumadocs"
  const [components, presetStyles, upstream, license] = await Promise.all([
    readShared("site.css").then((bytes) => bytes.toString("utf8")),
    presetStylesheet,
    fumadocs ? Promise.all([readAsset("fumadocs/lenso.css"), readAsset("fumadocs/theme.css")]) : [],
    fumadocs
      ? Promise.all([readAsset("fumadocs/LENSO-LICENSE"), readAsset("fumadocs/LICENSE")]).then(
          (files) => files.join("\n"),
        )
      : "",
  ])
  const fontFiles = ["Geist", "Geist-Latin", "Geist-Mono", "Geist-Mono-Latin"]
  const fonts =
    theme.preset === "default"
      ? await Promise.all([
          readShared("fonts.css").then((bytes) => bytes.toString("utf8")),
          Promise.all(
            fontFiles.map(async (source) => {
              const font = await readShared(`fonts/${source}.woff2`)
              const file = `${source}-${digest(font).slice(0, 12)}.woff2`
              await writeFile(join(output, "assets", file), font)
              return [source, file] as const
            }),
          ),
        ]).then(([css, files]) =>
          files.reduce(
            (stylesheet, [source, file]) =>
              stylesheet.replace(`./fonts/${source}.woff2`, `./${file}`),
            css,
          ),
        )
      : ""
  const notice = fonts ? (await readShared("fonts/Geist-OFL.txt")).toString("utf8") : license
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
  const styles = fumadocs
    ? `@layer shared, lenso-docs, lenso-theme, adapter;
@layer shared { ${components} }
${lensoStyles}
@layer adapter { ${presetStyles} }`
    : components + presetStyles
  const responsive = styles
    .replaceAll("/* mobile */560px", mobileBreakpoint)
    .replaceAll("/* narrow */900px", narrowBreakpoint)
  return `${notice ? `/*!\n${notice}\n*/\n` : ""}@layer docs.tokens, docs.components;
${fonts}
${themeTokenStyles(theme)}
@layer docs.components {
${responsive}
}
`
}
