import { Children, createElement, Fragment, type ReactNode } from "react"
import type { SurfaceMarkup } from "@docs-sdk-dev/web/document"
import styleToJs from "style-to-js"
import { contentProperties } from "./content-properties.js"

const voidElements = new Set(
  "area base br col embed hr img input link meta param source track wbr".split(" "),
)

export const surfaceMarkup: SurfaceMarkup<ReactNode> = {
  element(node, children) {
    const props = contentProperties(node)
    const style = node.attrs.find(({ name }) => name === "style")
    if (style) props.style = styleToJs(style.value, { reactCompat: true })
    if (node.tagName === "input") {
      props.defaultValue = props.value
      props.defaultChecked = props.checked
      delete props.value
      delete props.checked
    }
    return voidElements.has(node.tagName)
      ? createElement(node.tagName, props)
      : createElement(node.tagName, props, children())
  },
  text: (value) => value,
  group: (children) => createElement(Fragment, null, ...Children.toArray(children)),
  template: (node, html) =>
    createElement("template", {
      ...contentProperties(node),
      dangerouslySetInnerHTML: { __html: html },
    }),
}
