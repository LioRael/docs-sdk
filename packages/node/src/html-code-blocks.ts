import { parseFragment, type DefaultTreeAdapterTypes as Html } from "parse5"

export interface ProjectedCodeBlock {
  start: number
  end: number
  code: string
  language?: string
  twoslash: boolean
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
      if (
        !location?.endTag ||
        child.attrs.length !== Number(twoslash) ||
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
      const [text] = code.childNodes
      if (code.childNodes.length > 1 || (text && !("value" in text))) continue
      blocks.push({
        start: location.startOffset,
        end: location.endOffset,
        code: text?.value ?? "",
        language,
        twoslash,
      })
    }
  }
  visit(parseFragment(html, { sourceCodeLocationInfo: true }))
  return blocks.sort((a, b) => a.start - b.start)
}
