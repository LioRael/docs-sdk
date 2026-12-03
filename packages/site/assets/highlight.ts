import { codeToTokens, isSupportedLanguage, type Theme } from "@pierre/highlights"
import {
  codeAnnotationAttribute,
  codeFrameAttribute,
  defaultCodeLineNumbers,
  isPlainCode,
  type CodeAnnotations,
  type CodeAnnotator,
} from "@docs-sdk-dev/web/code-block"
import type { CodePresentation } from "@docs-sdk-dev/solid"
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

const attribute = (text: string) => encode(text).replaceAll('"', "&quot;")

/**
 * Code with its annotations: each hovered range carries its type for the client's tooltip, each expected error is
 * underlined, and queried types and error messages follow their line inside a span that copying leaves out.
 */
function annotatedHtml(annotations: CodeAnnotations, language: string, options: CodePresentation) {
  const source = annotations.code.split("\n")
  const lines = tokenize(annotations.code, language, options) ?? source.map((text) => [{ text }])
  const { hovers, errors } = annotations
  let lineStart = 0
  return lines
    .map((line, index) => {
      const start = lineStart
      const end = start + source[index]!.length
      lineStart = end + 1
      const within = (range: { start: number; length: number }) =>
        range.start < end && range.start + range.length > start
      const ranges = [...hovers.filter(within), ...errors.filter(within)]
      const cuts = ranges.flatMap((range) => [
        range.start - start,
        range.start + range.length - start,
      ])
      let html = ""
      let column = 0
      for (const piece of line) {
        let at = 0
        while (at < piece.text.length) {
          const next = Math.min(
            piece.text.length,
            ...cuts.filter((cut) => cut > column + at).map((cut) => cut - column),
          )
          const offset = start + column + at
          const covers = (range: { start: number; length: number }) =>
            offset >= range.start && offset < range.start + range.length
          let out = pieceHtml(piece, piece.text.slice(at, next))
          if (errors.some(covers)) out = `<span data-docs-code-error>${out}</span>`
          const hover = hovers.find(covers)
          if (hover)
            out = `<span data-docs-type="${attribute(hover.text)}"${hover.docs ? ` data-docs-type-docs="${attribute(hover.docs)}"` : ""}>${out}</span>`
          html += out
          at = next
        }
        column += piece.text.length
      }
      const notes = [
        ...annotations.queries.map((query) => ({ ...query, kind: "query", marker: "^ " })),
        ...errors.map((error) => ({
          ...error,
          kind: "error",
          marker: "",
          text: error.code === undefined ? error.text : `${error.text} (${error.code})`,
        })),
      ].filter((note) => note.start >= start && note.start <= end)
      for (const note of notes) {
        const indent = " ".repeat(note.start - start)
        const text = (note.marker + note.text).replaceAll(
          "\n",
          "\n" + indent + " ".repeat(note.marker.length),
        )
        html += `<span ${codeAnnotationAttribute} data-docs-code-note="${note.kind}">${encode("\n" + indent + text)}</span>`
      }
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
  annotate?: { annotator: CodeAnnotator; source?: string },
) {
  if (!html.includes("<pre><code") && !html.includes("<pre data-docs-twoslash")) return html
  return html.replace(
    /<pre( data-docs-twoslash="")?><code(?: class="language-([\w#+.-]+)")?>([^]*?)<\/code><\/pre>/g,
    (block, twoslash: string | undefined, language: string | undefined, body: string) => {
      if ((!language && !options.lineNumbers) || body.includes("<")) return block
      const code = decode(body)
      const annotations =
        twoslash && language && annotate
          ? annotate.annotator({
              code: code.replace(/\n$/, ""),
              language,
              meta: "twoslash",
              ...(annotate.source && { source: annotate.source }),
            })
          : undefined
      if (annotations)
        return `<pre data-highlighted data-docs-twoslash><code class="language-${language}">${annotatedHtml(
          { ...annotations, code: annotations.code.replace(/\n$/, "") },
          language!,
          options,
        )}${code.endsWith("\n") ? "\n" : ""}</code></pre>`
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
      const ending = rendered.endsWith("\n") ? "\n" : ""
      const lines = rendered.replace(/\n$/, "").split("\n")
      const gutter = ` style="--docs-line-digits:${String(lines.length).length}ch"`
      const inner = lines
        .map(
          (line, index) => `<span aria-hidden="true" data-docs-line="${index + 1}"></span>${line}`,
        )
        .join("\n")
      const label = language ? ` class="language-${language}"` : ""
      return `<pre${highlighted !== null ? " data-highlighted" : ""}${gutter}><code${label}>${inner}${ending}</code></pre>`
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
