import { dynamic, type JSX } from "@solidjs/web"
import type { SurfaceMarkup } from "@docs-sdk-dev/web/document"

type Element = Parameters<SurfaceMarkup<JSX.Element>["element"]>[0]

function attributes(node: Element) {
  return Object.fromEntries(
    node.attrs
      .filter(({ name }) => !/^on/i.test(name) && name !== "ref" && name !== "children")
      .map(({ name, prefix, value }) => [prefix ? prefix + ":" + name : name, value]),
  )
}

export const surfaceMarkup: SurfaceMarkup<JSX.Element> = {
  element: (node, children) =>
    dynamic(() => node.tagName as keyof JSX.IntrinsicElements)({
      ...attributes(node),
      ...(node.namespaceURI !== "http://www.w3.org/1999/xhtml" && { xmlns: node.namespaceURI }),
      get children() {
        return children()
      },
    }),
  text: (value) => value,
  group: (children) => children,
  template: (node, html) =>
    dynamic(() => "template" as const)({ ...attributes(node), innerHTML: html }),
}
