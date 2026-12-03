import { createElement } from "react"
import type { EditionPart } from "@docs-sdk-dev/core/reader"
import type { DocsLink } from "./navigation.js"

function DimensionOption({ part, link: Link }: { part: EditionPart; link?: DocsLink }) {
  const { hreflang, href, ...rest } = part.attrs
  if (part.element === "a" && href !== undefined) {
    const props = {
      ...rest,
      href,
      hrefLang: hreflang,
      children: part.text,
      "aria-current": rest["aria-current"] === "page" ? ("page" as const) : undefined,
    }
    return Link ? createElement(Link, props) : createElement("a", props)
  }
  return createElement("span", rest, part.text)
}

export const DimensionSwitcher = {
  Root: "nav",
  Options: "ul",
  Trigger: "summary",
  Option: DimensionOption,
} as const
