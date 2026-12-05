import { codeToTokens, isSupportedLanguage, type Theme } from "@pierre/highlights"
import {
  annotatedCodeLines,
  codeAnnotationAttribute,
  codeFrameAttribute,
  defaultCodeLineNumbers,
  isPlainCode,
  type CodeAnnotations,
  type CodeAnnotator,
} from "@docs-sdk-dev/web/code-block"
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
const defaults: CodePresentation = { light: "github", dark: "github", lineNumbers: false }

const hex = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i
const decode = (html: string) =>
  html.replace(
    /&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi,
    (_, hexCode: string, decimal: string, name: string) =>
      hexCode
        ? String.fromCodePoint(parseInt(hexCode, 16))
        : decimal
          ? String.fromCodePoint(Number(decimal))
          : ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[
              name.toLowerCase()
            ]!,
  )
const encode = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

type Piece = { text: string; light?: string; dark?: string }

const cache = new Map<string, Piece[][] | null>()

/** The colored tokens of each line, or null to keep the block as it is (unknown language, or tokens that do not
 * reproduce the source exactly). */
function tokenize(code: string, language: string, options: CodePresentation): Piece[][] | null {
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

const pieceHtml = (piece: Piece, text = piece.text) =>
  piece.light || piece.dark
    ? `<span style="--docs-token-light:${piece.light ?? "currentColor"};--docs-token-dark:${piece.dark ?? "currentColor"}">${encode(text)}</span>`
    : encode(text)

function highlight(code: string, language: string, options: CodePresentation): string | null {
  return (
    tokenize(code, language, options)
      ?.map((line) => line.map((piece) => pieceHtml(piece)).join(""))
      .join("\n") ?? null
  )
}

function numberCodeLines(html: string) {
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

const attribute = (text: string) => encode(text).replaceAll('"', "&quot;")

/**
 * Code with its annotations: each hovered range carries its type for the client's tooltip, each expected error is
 * underlined, and queried types and error messages follow their line inside a span that copying leaves out. Numbered
 * blocks give note lines an empty gutter, so notes stay aligned with the code above them.
 */
function annotatedHtml(
  annotations: CodeAnnotations,
  language: string,
  options: CodePresentation,
  numbered: boolean,
) {
  const tokens = tokenize(annotations.code, language, options) ?? undefined
  const gutter = (line: number | "") =>
    numbered ? `<span aria-hidden="true" data-docs-line="${line}"></span>` : ""
  return annotatedCodeLines<Piece>(annotations, tokens)
    .map(({ pieces, notes }, index) => {
      let html = gutter(index + 1)
      for (const piece of pieces) {
        let out = pieceHtml(piece.token, piece.text)
        if (piece.error) out = `<span data-docs-code-error>${out}</span>`
        if (piece.type)
          out = `<span data-docs-type="${attribute(piece.type.text)}"${piece.type.docs ? ` data-docs-type-docs="${attribute(piece.type.docs)}"` : ""}>${out}</span>`
        html += out
      }
      for (const note of notes)
        html += `<span ${codeAnnotationAttribute} data-docs-code-note="${note.kind}">${note.lines
          .map((line) => "\n" + gutter("") + encode(line))
          .join("")}</span>`
      return html
    })
    .join("\n")
}

/** Decorate static fences while preserving the exact code text consumed by copy and diagrams. */
export function highlightHtml(
  html: string,
  renderMath?: (tex: string) => string | null,
  options = defaults,
  uiSdk = false,
  annotate?: {
    annotator?: CodeAnnotator
    annotations?: Readonly<Record<number, CodeAnnotations>>
    source?: string
  },
) {
  if (!html.includes("<pre><code") && !html.includes("<pre data-docs-twoslash")) return html
  return html.replace(
    /<pre( data-docs-twoslash="")?><code(?: class="language-([\w#+.-]+)")?>([^]*?)<\/code><\/pre>/g,
    (
      block,
      twoslash: string | undefined,
      language: string | undefined,
      body: string,
      offset: number,
    ) => {
      if ((!language && !options.lineNumbers) || body.includes("<")) return block
      const code = decode(body)
      const annotations =
        twoslash && language && annotate
          ? (annotate.annotations?.[offset] ??
            annotate.annotator?.({
              code: code.replace(/\n$/, ""),
              language,
              meta: "twoslash",
              ...(annotate.source && { source: annotate.source }),
            }))
          : undefined
      if (annotations) {
        const shown = annotations.code.replace(/\n$/, "")
        const numbered = options.lineNumbers && (!uiSdk || defaultCodeLineNumbers(language, shown))
        const gutter = numbered
          ? ` style="--docs-line-digits:${String(shown.split("\n").length).length}ch"`
          : ""
        return `<pre data-highlighted data-docs-twoslash${gutter}><code class="language-${language}">${annotatedHtml(
          { ...annotations, code: shown },
          language!,
          options,
          numbered,
        )}${code.endsWith("\n") ? "\n" : ""}</code></pre>`
      }
      if (language === "math" && renderMath) {
        const formula = renderMath(code.trimEnd())
        if (formula || !options.lineNumbers) return formula ?? block
      }
      const trailing = code.endsWith("\n") ? "\n" : ""
      const source = trailing ? code.slice(0, -1) : code
      const highlighted = language ? highlight(source, language, options) : null
      const numbered = options.lineNumbers && (!uiSdk || defaultCodeLineNumbers(language, source))
      if (highlighted === null && !numbered) return block
      const rendered = highlighted === null ? body : highlighted + trailing
      if (!numbered)
        return `<pre data-highlighted><code class="language-${language}">${rendered}</code></pre>`
      const { code: inner, digits } = numberCodeLines(rendered)
      const label = language ? ` class="language-${language}"` : ""
      return `<pre${highlighted !== null ? " data-highlighted" : ""} style="--docs-line-digits:${digits}ch"><code${label}>${inner}</code></pre>`
    },
  )
}

export function frameCodeHtml(html: string) {
  return html.replace(
    /(<figure><figcaption>[^<]*<\/figcaption>)?(<pre\b[^>]*><code(?: class="language-([\w#+.-]+)")?>[^]*?<\/code><\/pre>)/g,
    (_, caption: string | undefined, block: string, language: string | undefined) => {
      const pre = block.replace(
        "<pre",
        `<pre tabindex="0"${isPlainCode(language) ? " data-docs-code-text" : ""}`,
      )
      return caption
        ? caption.replace("<figure>", `<figure ${codeFrameAttribute}>`) + pre
        : `<div ${codeFrameAttribute}>${pre}</div>`
    },
  )
}
