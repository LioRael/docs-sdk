import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import type { ResolvedTheme, SyntaxPalette } from "@docs-sdk-dev/core/theme"

export interface CodePresentation {
  light: SyntaxPalette
  dark: SyntaxPalette
  lineNumbers: boolean
}

export type SiteRenderTheme = Pick<ResolvedTheme, "appearance" | "density" | "contrast" | "preset"> & { code: CodePresentation }

const geistLatin = "U+0000-017F,U+0300-036F,U+2000-206F,U+20AC,U+2122,U+2190-21FF,U+2212,U+FEFF,U+FFFD"

export async function themeStyles(theme: ResolvedTheme, output: string, digest: (value: Uint8Array) => string) {
  const readAsset = (file: string) => readFile(new URL(`../assets/${file}`, import.meta.url), "utf8")
  const presetAsset = theme.preset === "default" ? "ui-sdk.css" : theme.preset === "fumadocs" ? "fumadocs.css" : undefined
  const fumadocs = theme.preset === "fumadocs"
  const [components, presetStyles, upstream, license] = await Promise.all([
    readAsset("style.css"), presetAsset ? readAsset(presetAsset) : "",
    fumadocs ? Promise.all([readAsset("fumadocs/lenso.css"), readAsset("fumadocs/theme.css")]) : [],
    fumadocs ? Promise.all([readAsset("fumadocs/LENSO-LICENSE"), readAsset("fumadocs/LICENSE")]).then(files => files.join("\n")) : "",
  ])
  const fonts = theme.preset === "default" ? await Promise.all(["Geist", "Geist-Mono"].flatMap(name =>
    [false, true].map(async latin => {
      const source = latin ? `${name}-Latin` : name
      const font = await readFile(new URL(`../assets/fonts/${source}.woff2`, import.meta.url))
      const file = `${source}-${digest(font).slice(0, 12)}.woff2`
      await writeFile(join(output, "assets", file), font)
      const range = latin ? ` unicode-range: ${geistLatin};` : ""
      return `@font-face { font-family: "${name.replace("-", " ")}"; src: url("./${file}") format("woff2"); font-weight: 100 900; font-display: swap;${range} }`
    }),
  )) : []
  const notice = fonts.length ? await readAsset("fonts/Geist-OFL.txt") : license
  const declarations = (scheme: "light" | "dark") => Object.entries(theme[scheme]).flatMap(([domain, tokens]) =>
    Object.entries(tokens).filter(([key, value]) => scheme === "light" ||
      (theme.light[domain as keyof typeof theme.light] as Record<string, string>)[key] !== value).map(([key, value]) => {
      const name = key.replace(/[A-Z]/g, letter => "-" + letter.toLowerCase())
      return `--docs-${domain === "colors" ? "color" : domain}-${name}: ${value};`
    })).join("\n")
  const { mobileBreakpoint, narrowBreakpoint } = theme.light.layout
  const lensoStyles = upstream.join("\n")
    .replaceAll("48rem <= width < 80rem", `width > ${mobileBreakpoint}) and (width <= ${narrowBreakpoint}`)
    .replaceAll(/width (?:>= 48rem|> 43rem)/g, `width > ${mobileBreakpoint}`)
    .replaceAll(/(?:width < 48rem|max-width: 43rem)/g, `width <= ${mobileBreakpoint}`)
    .replaceAll("width >= 80rem", `width > ${narrowBreakpoint}`)
    .replaceAll(/(?:width < 80rem|max-width: 64rem)/g, `width <= ${narrowBreakpoint}`)
  const styles = fumadocs ? `@layer shared, lenso-docs, lenso-theme, adapter;
@layer shared { ${components} }
${lensoStyles}
@layer adapter { ${presetStyles} }` : components + presetStyles
  const responsive = styles.replaceAll("/* mobile */560px", mobileBreakpoint).replaceAll("/* narrow */900px", narrowBreakpoint)
  const shadows = theme.light.shape.elevation === "raised"
  return `${notice ? `/*!\n${notice}\n*/\n` : ""}@layer docs.tokens, docs.components;
${fonts.join("\n")}
@layer docs.tokens {
  :root { ${declarations("light")}
    --docs-dialog-shadow: ${shadows ? "0 20px 50px rgb(0 0 0 / .25)" : "none"};
    --docs-menu-shadow: ${shadows ? "0 8px 24px rgb(0 0 0 / .12)" : "none"};
  }
  @media (prefers-color-scheme: dark) { :root:not([data-docs-theme="light"]) { ${declarations("dark")} } }
  :root[data-docs-theme="dark"] { ${declarations("dark")} }
}
@layer docs.components {
${responsive}
}
`
}
