import { codeToTokens, isSupportedLanguage, type Theme } from "@pierre/highlights"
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

const cache = new Map<string, string | null>()

/** The highlighted inner HTML of a code block, or null to keep it as it is (unknown language, or tokens that do not
 * reproduce the source exactly). */
function highlight(code: string, language: string, options: CodePresentation): string | null {
  const key = `${options.light}:${options.dark}:${language}\n${code}`
  const cached = cache.get(key)
  if (cached !== undefined) return cached
  let result: string | null = null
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
        result = lines
          .map((line) =>
            line
              .map((token) => {
                const lightColor = token.htmlStyle?.["--hls-light"]
                const darkColor = token.htmlStyle?.["--hls-dark"]
                if (
                  (lightColor && !hex.test(lightColor)) ||
                  (darkColor && !hex.test(darkColor)) ||
                  (!lightColor && !darkColor)
                )
                  return encode(token.content)
                return `<span style="--docs-token-light:${lightColor ?? "currentColor"};--docs-token-dark:${darkColor ?? "currentColor"}">${encode(token.content)}</span>`
              })
              .join(""),
          )
          .join("\n")
      }
    } catch {
      result = null
    }
  }
  cache.set(key, result)
  return result
}

/** Decorate static fences while preserving the exact code text consumed by copy and diagrams. */
export function highlightHtml(
  html: string,
  renderMath?: (tex: string) => string | null,
  options = defaults,
  uiSdk = false,
) {
  if (!html.includes("<pre><code")) return html
  return html.replace(
    /<pre><code(?: class="language-([\w#+.-]+)")?>([^]*?)<\/code><\/pre>/g,
    (block, language: string | undefined, body: string) => {
      if ((!language && !options.lineNumbers) || body.includes("<")) return block
      const code = decode(body)
      if (language === "math" && renderMath) {
        const formula = renderMath(code.trimEnd())
        if (formula || !options.lineNumbers) return formula ?? block
      }
      const trailing = code.endsWith("\n") ? "\n" : ""
      const source = trailing ? code.slice(0, -1) : code
      const highlighted = language ? highlight(source, language, options) : null
      const numbered =
        options.lineNumbers && (!uiSdk || (!plainCode(language) && source.includes("\n")))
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

const plainCode = (language?: string) =>
  !language || /^(?:ansi|text|txt|plaintext)$/i.test(language)

export function frameCodeHtml(html: string) {
  return html.replace(
    /(<figure><figcaption>[^<]*<\/figcaption>)?(<pre\b[^>]*><code(?: class="language-([\w#+.-]+)")?>[^]*?<\/code><\/pre>)/g,
    (_, caption: string | undefined, block: string, language: string | undefined) => {
      const pre = block.replace(
        "<pre",
        `<pre tabindex="0"${plainCode(language) ? " data-docs-code-text" : ""}`,
      )
      return caption
        ? caption.replace("<figure>", "<figure data-docs-code-frame>") + pre
        : `<div data-docs-code-frame>${pre}</div>`
    },
  )
}
