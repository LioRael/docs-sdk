import { encode, numberCodeLines } from "./code-lines.ts"
import {
  annotatedCodeLines,
  codeAnnotationAttribute,
  codeFrameAttribute,
  defaultCodeLineNumbers,
  isPlainCode,
  type CodeAnnotations,
  type CodeAnnotator,
} from "@docs-sdk-dev/web/code-block"
import type { CodePresentation, SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"
import {
  projectedCodeBlocks,
  type ProjectedCodeBlock,
} from "@docs-sdk-dev/node/internal/web-serving"
import {
  compactTokens,
  defaults,
  highlight,
  highlightLine,
  pieceHtml,
  tokenize,
  type Piece,
} from "./highlight.ts"

const attribute = (text: string) => encode(text).replaceAll('"', "&quot;")

let lastProjection: { html: string; blocks: readonly ProjectedCodeBlock[] } | undefined

function scanProjection(html: string) {
  if (lastProjection?.html !== html) lastProjection = { html, blocks: projectedCodeBlocks(html) }
  return lastProjection.blocks
}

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
  sharedPalette: boolean,
) {
  const tokens = tokenize(annotations.code, language, options) ?? undefined
  const gutter = (line: number | "") =>
    numbered ? `<span aria-hidden="true" data-docs-line="${line}"></span>` : ""
  const palette = new Map<string, number>()
  const digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_"
  const rangeDigit = (value: number) => digits[value] ?? "~" + value + "."
  const html = annotatedCodeLines<Piece>(annotations, tokens)
    .map(({ pieces, notes }, index) => {
      let html = gutter(index + 1)
      for (let i = 0; i < pieces.length; i++) {
        const piece = pieces[i]!
        const render = (part: typeof piece) => {
          const text = pieceHtml(part.token, part.text, sharedPalette)
          return part.error ? `<span data-docs-code-error>${text}</span>` : text
        }
        let out = render(piece)
        if (piece.type) {
          // A single range may span several syntax tokens. Give it one keyboard stop.
          while (
            pieces[i + 1]?.type?.text === piece.type.text &&
            pieces[i + 1]?.type?.docs === piece.type.docs
          )
            out += render(pieces[++i]!)
          let offset = 0
          let last = 0
          let ranges = ""
          tokenize(piece.type.text, "ts", options)?.forEach((tokens, line) => {
            if (line) offset++
            for (const token of tokens) {
              const start = offset
              offset += token.text.length
              if (!token.light && !token.dark) continue
              const colors = (token.light ?? "") + "," + (token.dark ?? "")
              const index = palette.get(colors) ?? palette.size
              palette.set(colors, index)
              ranges += rangeDigit(start - last) + rangeDigit(offset - start) + rangeDigit(index)
              last = offset
            }
          })
          out = `<span data-docs-type="${attribute(piece.type.text)}"${ranges?.length ? ` data-docs-type-colors="${ranges}"` : ""}${piece.type.docs ? ` data-docs-type-docs="${attribute(piece.type.docs)}"` : ""}>${out}</span>`
        }
        html += out
      }
      for (const note of notes)
        html += `<span ${codeAnnotationAttribute} data-docs-code-note="${note.kind}">${note.lines
          .map((line) => "\n" + gutter("") + encode(line))
          .join("")}</span>`
      return html
    })
    .join("\n")
  return { html, palette: [...palette.keys()].join(";") }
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
    blocks?: readonly ProjectedCodeBlock[]
    source?: string
    sharedPalette?: boolean
    deferTokens?: boolean
  },
) {
  if (!html.includes("<pre")) return html
  const sharedPalette = annotate?.sharedPalette ?? false
  let offset = 0
  const output: string[] = []
  const blocks = annotate?.blocks ?? scanProjection(html)
  // Large reference pages can otherwise spend most of their DOM on offscreen syntax spans.
  const defer = annotate?.deferTokens && sharedPalette && html.length >= 16_384
  for (const [index, block] of blocks.entries()) {
    const rendered = render(
      block,
      !!defer && ((blocks.length >= 24 && index >= 2) || block.code.length >= 8_192),
    )
    if (rendered == null) continue
    const source = block.sourceAttribute
    output.push(
      html.slice(offset, block.start),
      source
        ? rendered.replace(
            /<(?:pre|span)\b/,
            (tag) => `${tag} ${source.name}="${attribute(source.value)}"`,
          )
        : rendered,
    )
    offset = block.end
  }
  if (offset === 0) return html
  output.push(html.slice(offset))
  return output.join("")

  function render(
    { code, language, twoslash, start, end, lines }: ProjectedCodeBlock,
    compact: boolean,
  ) {
    if (lines) {
      const tokens = language && tokenize(code, language, options)
      if (!tokens) return
      const result: string[] = []
      let cursor = start
      for (const [index, line] of lines.entries()) {
        result.push(html.slice(cursor, line.start), highlightLine(tokens[index]!, sharedPalette))
        cursor = line.end
      }
      result.push(html.slice(cursor, end))
      return result.join("").replace("<pre", "<pre data-highlighted")
    }
    if (!language && !options.lineNumbers) return undefined
    const annotations =
      twoslash && language && annotate
        ? (annotate.annotations?.[start] ??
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
      const rendered = annotatedHtml(
        { ...annotations, code: shown },
        language!,
        options,
        numbered,
        sharedPalette,
      )
      const colors = rendered.palette ? ` data-docs-type-palette="${rendered.palette}"` : ""
      return `<pre data-highlighted data-docs-twoslash${colors}${gutter}><code class="language-${language}">${rendered.html}${code.endsWith("\n") ? "\n" : ""}</code></pre>`
    }
    if (language === "math" && renderMath) {
      const formula = renderMath(code.trimEnd())
      if (formula || !options.lineNumbers) return formula
    }
    const trailing = code.endsWith("\n") ? "\n" : ""
    const source = trailing ? code.slice(0, -1) : code
    const numbered = options.lineNumbers && (!uiSdk || defaultCodeLineNumbers(language, source))
    if (compact && language && !numbered && !twoslash) {
      const runs = compactTokens(code, language, options)
      if (runs)
        return `<pre data-docs-tokens="${runs}"><code class="language-${language}">${encode(code)}</code></pre>`
    }
    const highlighted = language ? highlight(source, language, options, sharedPalette) : null
    if (highlighted === null && !numbered) return undefined
    const rendered = highlighted === null ? encode(code) : highlighted + trailing
    if (!numbered)
      return `<pre data-highlighted><code class="language-${language}">${rendered}</code></pre>`
    const { code: inner, digits } = numberCodeLines(rendered)
    const label = language ? ` class="language-${language}"` : ""
    return `<pre${highlighted !== null ? " data-highlighted" : ""} style="--docs-line-digits:${digits}ch"><code${label}>${inner}</code></pre>`
  }
}

/** Both Site renderers use the published annotations until a scoped theme changes the annotator. */
export function createSiteHighlighter(
  assets: SitePageRenderInput["assets"],
  renderMath: Parameters<typeof highlightHtml>[1],
  annotateCode?: CodeAnnotator,
  baseAnnotator?: CodeAnnotator,
) {
  const uiSdk = assets.theme?.skin !== "fumadocs"
  const sharedPalette = uiSdk && (assets.theme?.cssMode ?? "extend") === "extend"
  return (html: string, source?: string, annotations?: Readonly<Record<number, CodeAnnotations>>) =>
    highlightHtml(html, renderMath, assets.theme?.code, uiSdk, {
      annotator: assets.compileCode === false ? undefined : annotateCode,
      annotations: annotateCode === baseAnnotator ? annotations : undefined,
      blocks: assets.codeBlocks?.get(html),
      sharedPalette,
      deferTokens: !!assets.script,
      source,
    })
}

export function focusableCodeHtml(block: string, language?: string) {
  return block.replace(
    "<pre",
    `<pre tabindex="0"${isPlainCode(language) ? " data-docs-code-text" : ""}`,
  )
}

export function frameCodeHtml(html: string) {
  return html.replace(
    /(<figure><figcaption>[^<]*<\/figcaption>)?(<pre\b[^>]*><code(?: class="language-([\w#+.-]+)")?>[^]*?<\/code><\/pre>)/g,
    (_, caption: string | undefined, block: string, language: string | undefined) => {
      const pre = focusableCodeHtml(block, language)
      return caption
        ? caption.replace("<figure>", `<figure ${codeFrameAttribute}>`) + pre
        : `<div ${codeFrameAttribute}>${pre}</div>`
    },
  )
}
