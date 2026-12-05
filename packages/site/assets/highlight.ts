import { codeToTokens, isSupportedLanguage, type Theme } from "@pierre/highlights"
import type { CodePresentation } from "@docs-sdk-dev/node/internal/site-build"
import type { SyntaxPalette } from "@docs-sdk-dev/core/theme"
import ayuLight from "@pierre/highlights/themes/ayu-light"
import ayuDark from "@pierre/highlights/themes/ayu-dark"
import contrastLight from "@pierre/highlights/themes/github-light-high-contrast"
import contrastDark from "@pierre/highlights/themes/github-dark-high-contrast"
import dark from "@pierre/highlights/themes/github-dark"
import light from "@pierre/highlights/themes/github-light"

/**
 * Syntax highlighting for the site, as Lenso Docs does it: Pierre Highlights tokenizes each labelled code block at
 * build time, and every token carries its light and dark colors as CSS variables, so one HTML page serves both color
 * schemes with no script. Core's HTML, the published Markdown and agent output stay plain; this runs only when the
 * site renders a page.
 */

// GitHub's comment colors are too faint on these backgrounds; these keep 4.5:1 contrast, as in Lenso Docs.
function withCommentColor(theme: Theme, color: string): Theme {
  const syntax = Object.fromEntries(
    Object.entries(theme.style.syntax ?? {}).map(([scope, style]) => [
      scope,
      scope === "comment" || scope.startsWith("comment.")
        ? typeof style === "string"
          ? color
          : { ...style, color }
        : style,
    ]),
  )
  return { ...theme, style: { ...theme.style, syntax } }
}
const palettes: Record<SyntaxPalette, { light: Theme; dark: Theme }> = {
  github: { light: withCommentColor(light, "#616973"), dark: withCommentColor(dark, "#a1aab7") },
  "github-high-contrast": { light: contrastLight, dark: contrastDark },
  ayu: { light: ayuLight, dark: ayuDark },
}
export const defaults: CodePresentation = { light: "github", dark: "github", lineNumbers: false }

const hex = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i
export const encode = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

export type Piece = { text: string; light?: string; dark?: string }

const cache = new Map<string, Piece[][] | null>()

/** The colored tokens of each line, or null to keep the block as it is (unknown language, or tokens that do not
 * reproduce the source exactly). */
export function tokenize(
  code: string,
  language: string,
  options: CodePresentation,
): Piece[][] | null {
  const key = `${options.light}:${options.dark}:${language}\n${code}`
  const cached = cache.get(key)
  if (cached !== undefined) return cached
  let result: Piece[][] | null = null
  if (language !== "ansi" && isSupportedLanguage(language)) {
    try {
      const themes = { light: palettes[options.light].light, dark: palettes[options.dark].dark }
      const lines = codeToTokens(code, {
        lang: language,
        themes,
        defaultColor: false,
        tokenizeMaxLineLength: 10_000,
      }).tokens
      const source = code.split("\n")
      if (
        lines.length === source.length &&
        lines.every((line, index) => line.map((token) => token.content).join("") === source[index])
      ) {
        result = lines.map((line) =>
          line.map((token) => {
            const light = token.htmlStyle?.["--hls-light"]
            const dark = token.htmlStyle?.["--hls-dark"]
            return (light && !hex.test(light)) || (dark && !hex.test(dark)) || (!light && !dark)
              ? { text: token.content }
              : { text: token.content, light, dark }
          }),
        )
      }
    } catch {
      result = null
    }
  }
  cache.set(key, result)
  return result
}

export const pieceHtml = (piece: Piece, text = piece.text) =>
  piece.light || piece.dark
    ? `<span style="--docs-token-light:${piece.light ?? "currentColor"};--docs-token-dark:${piece.dark ?? "currentColor"}">${encode(text)}</span>`
    : encode(text)

export function highlight(
  code: string,
  language: string,
  options: CodePresentation,
): string | null {
  return (
    tokenize(code, language, options)
      ?.map((line) => line.map((piece) => pieceHtml(piece)).join(""))
      .join("\n") ?? null
  )
}

export function numberCodeLines(html: string) {
  const lines = html.replace(/\n$/, "").split("\n")
  const code = lines
    .map((line, index) => `<span aria-hidden="true" data-docs-line="${index + 1}"></span>${line}`)
    .join("\n")
  return { code: code + (html.endsWith("\n") ? "\n" : ""), digits: String(lines.length).length }
}

export function highlightExampleSource(
  code: string,
  file: string,
  appearance: { light?: string; dark?: string },
) {
  const language = /\.([a-z0-9]+)$/i.exec(file)?.[1]?.toLowerCase()
  if (!language) return null
  const palette = (name: string | undefined, fallback: SyntaxPalette) =>
    name && Object.hasOwn(palettes, name) ? (name as SyntaxPalette) : fallback
  const source = code.replaceAll("\r\n", "\n")
  const highlighted = highlight(source, language, {
    ...defaults,
    light: palette(appearance.light, defaults.light),
    dark: palette(appearance.dark, defaults.dark),
  })
  return highlighted === null ? null : numberCodeLines(highlighted)
}
