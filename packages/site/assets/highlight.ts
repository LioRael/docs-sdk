import { encode, numberCodeLines } from "./code-lines.ts"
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
 * build time. A token uses either the shared default palette or its own light and dark CSS variables,
 * so one HTML page serves both color schemes with no script. Core's HTML, the published Markdown and agent output stay plain; this runs only when the
 * site renders a page.
 */

// The built-in code panels are tinted. Keep the default syntax readable on every
// panel without changing an author's choice of another light or dark palette.
function withSyntaxColors(theme: Theme, colors: Readonly<Record<string, string>>): Theme {
  const syntax = Object.fromEntries(
    Object.entries(theme.style.syntax ?? {}).map(([scope, style]) => {
      const original = typeof style === "string" ? style : style.color
      const color = original && colors[original.toLowerCase()]
      if (!color) return [scope, style]
      return [scope, typeof style === "string" ? color : { ...style, color }]
    }),
  )
  return { ...theme, style: { ...theme.style, syntax } }
}
const palettes: Record<SyntaxPalette, { light: Theme; dark: Theme }> = {
  github: {
    light: withSyntaxColors(light, {
      "#6a737d": "#616973",
      "#848d97": "#616973",
      "#d73a49": "#b92e40",
      "#22863a": "#1c7332",
      "#e36209": "#a84708",
    }),
    dark: withSyntaxColors(dark, {
      "#6a737d": "#a1aab7",
      "#848d97": "#a1aab7",
    }),
  },
  "github-high-contrast": { light: contrastLight, dark: contrastDark },
  ayu: { light: ayuLight, dark: ayuDark },
}
export const defaults: CodePresentation = { light: "github", dark: "github", lineNumbers: false }

const hex = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i
export type Piece = { text: string; light?: string; dark?: string }

// A dev server can see an unbounded sequence of code edits. Limit retained source
// across palettes, and keep small, frequently reused examples hot.
const maxCachedCharacters = 512 * 1024
const cache = new Map<string, Piece[][] | null>()
let cachedCharacters = 0

/** The colored tokens of each line, or null to keep the block as it is (unknown language, or tokens that do not
 * reproduce the source exactly). */
export function tokenize(
  code: string,
  language: string,
  options: CodePresentation,
): Piece[][] | null {
  const key = `${options.light}:${options.dark}:${language}\n${code}`
  const cached = cache.get(key)
  if (cached !== undefined) {
    cache.delete(key)
    cache.set(key, cached)
    return cached
  }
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
  if (key.length > maxCachedCharacters) return result
  while (cachedCharacters + key.length > maxCachedCharacters) {
    const oldest = cache.keys().next().value!
    cachedCharacters -= oldest.length
    cache.delete(oldest)
  }
  cache.set(key, result)
  cachedCharacters += key.length
  return result
}

// Match the shared token rules in web/styles/site.css. Other palettes and newly encountered
// color pairs retain their inline values instead of losing a color.
const sharedPairs = new Map([
  ["#6f42c1:#b392f0", 0],
  ["#24292e:#e1e4e8", 1],
  ["#032f62:#9ecbff", 2],
  ["#b92e40:#f97583", 3],
  ["#005cc5:#79b8ff", 4],
  ["#1c7332:#85e89d", 5],
  ["#616973:#a1aab7", 6],
])

/** Runs use UTF-16 lengths so the browser can slice the original text without parsing HTML. */
export function compactTokens(code: string, language: string, options: CodePresentation) {
  const lines = tokenize(code, language, options)
  if (!lines) return
  const runs: string[] = []
  let color = -1
  let length = 0
  function append(key: number, size: number) {
    if (color !== key) {
      if (length) runs.push(color + length.toString(36))
      color = key
      length = 0
    }
    length += size
  }
  for (const [index, line] of lines.entries()) {
    if (index) append(7, 1)
    for (const piece of line) {
      const key = !piece.light && !piece.dark ? 7 : sharedPairs.get(piece.light + ":" + piece.dark)
      if (key === undefined) return
      append(key, piece.text.length)
    }
  }
  append(-1, 0)
  return runs.length > 1 ? runs.join(",") : undefined
}

export function pieceHtml(piece: Piece, text = piece.text, sharedPalette = false) {
  if (!piece.light && !piece.dark) return encode(text)
  if (/^[ \t]*$/.test(text)) return text
  const key = sharedPalette ? sharedPairs.get(piece.light + ":" + piece.dark) : undefined
  return key === undefined
    ? `<span style="--docs-token-light:${piece.light ?? "currentColor"};--docs-token-dark:${piece.dark ?? "currentColor"}">${encode(text)}</span>`
    : `<span data-docs-token="${key}">${encode(text)}</span>`
}

/** Join adjacent tokens with the same appearance without crossing a line boundary. */
export function highlightLine(pieces: readonly Piece[], sharedPalette = false): string {
  let html = ""
  let cursor = 0
  while (cursor < pieces.length) {
    const piece = pieces[cursor++]!
    let content = piece.text
    while (cursor < pieces.length) {
      const next = pieces[cursor]!
      if (next.light !== piece.light || next.dark !== piece.dark) break
      content += next.text
      cursor++
    }
    html += pieceHtml(piece, content, sharedPalette)
  }
  return html
}

export function highlight(
  code: string,
  language: string,
  options: CodePresentation,
  sharedPalette = false,
): string | null {
  return (
    tokenize(code, language, options)
      ?.map((line) => highlightLine(line, sharedPalette))
      .join("\n") ?? null
  )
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
