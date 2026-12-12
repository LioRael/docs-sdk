import { parseFragment, type DefaultTreeAdapterTypes as Html } from "parse5"

export interface ProjectedCodeBlock {
  start: number
  end: number
  code: string
  language?: string
  twoslash: boolean
  /** Source coordinates from a host, preserved through syntax highlighting. */
  sourceAttribute?: { name: string; value: string }
  /** Source ranges inside the rendered markup of individual decorated lines. */
  lines?: readonly { start: number; end: number }[]
}

/** Locate the text-only code blocks emitted by the Markdown projection. */
export function projectedCodeBlocks(html: string): ProjectedCodeBlock[] {
  const blocks: ProjectedCodeBlock[] = []
  if (!html.includes("<pre")) return blocks

  function visit(parent: Html.ParentNode) {
    for (const child of parent.childNodes) {
      if (!("tagName" in child)) continue
      if (child.tagName !== "pre") {
        visit(child)
        continue
      }

      const [code] = child.childNodes
      const location = child.sourceCodeLocation
      const twoslash = child.attrs.some(({ name }) => name === "data-docs-twoslash")
      const sourceAttribute = child.attrs.find(
        ({ name, value }) =>
          /^data-docs-[a-z-]+-source$/.test(name) && /^[a-f0-9]{64}:[1-9]\d*$/.test(value),
      )
      const decorated = child.attrs.some(({ name }) => name === "data-docs-decorated-code")
      const decorationAttrs = ["data-docs-decorated-code", "data-docs-code-focus"]
      if (
        !location?.endTag ||
        (decorated
          ? child.attrs.some(({ name }) => !decorationAttrs.includes(name))
          : child.attrs.length !== Number(twoslash) + Number(!!sourceAttribute)) ||
        child.childNodes.length !== 1 ||
        !code ||
        !("tagName" in code) ||
        code.tagName !== "code" ||
        code.attrs.length > 1
      )
        continue
      const label = code.attrs[0]
      const language =
        label?.name === "class" ? /^language-([\w#+.-]+)$/.exec(label.value)?.[1] : undefined
      if (label && !language) continue
      if (decorated) {
        const lines = code.childNodes.flatMap((line) => {
          if (
            !("tagName" in line) ||
            line.tagName !== "span" ||
            !line.attrs.some(({ name }) => name === "data-docs-code-line")
          )
            return []
          const range = line.sourceCodeLocation
          const [text] = line.childNodes
          return range?.startTag && range.endTag && (!text || "value" in text)
            ? [
                {
                  start: range.startTag.endOffset,
                  end: range.endTag.startOffset,
                  value: text?.value ?? "",
                },
              ]
            : []
        })
        if (lines.length)
          blocks.push({
            start: location.startOffset,
            end: location.endOffset,
            code: lines.map(({ value }) => value).join("\n"),
            language,
            lines,
            twoslash: false,
          })
        continue
      }
      const [text] = code.childNodes
      if (code.childNodes.length > 1 || (text && !("value" in text))) continue
      blocks.push({
        start: location.startOffset,
        end: location.endOffset,
        code: text?.value ?? "",
        language,
        twoslash,
        ...(sourceAttribute && { sourceAttribute }),
      })
    }
  }
  visit(parseFragment(html, { sourceCodeLocationInfo: true }))
  return blocks.sort((a, b) => a.start - b.start)
}
