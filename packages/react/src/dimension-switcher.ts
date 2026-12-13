import { createElement } from "react"
import type { DimensionPreferenceProps } from "@docs-sdk-dev/web/dimension"
import type { EditionPart } from "@docs-sdk-dev/core"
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

function Preference({
  name,
  label,
  choices,
  valueLabel,
  available,
  hideSingle,
}: DimensionPreferenceProps) {
  if (available === undefined && !choices.length) return null
  const value = choices.find(({ current }) => current)?.value
  return createElement(
    "nav",
    {
      "aria-label": label,
      hidden:
        available === false ||
        (hideSingle && choices.filter((c) => c.available !== false).length < 2) ||
        undefined,
      "data-docs-hide-single": hideSingle ? "" : undefined,
      "data-docs-react-dimension": name,
      "data-docs-switcher": name,
      className: "docs-header-select",
      "data-slot": "edition-dimension",
    },
    createElement("span", null, value && (valueLabel?.(value) ?? value)),
  )
}

export const DimensionSwitcher = {
  Preference,
  Root: "nav",
  Options: "ul",
  Trigger: "summary",
  Option: DimensionOption,
} as const
