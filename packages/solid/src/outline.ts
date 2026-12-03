import { dynamic, type JSX } from "@solidjs/web"

import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"

export { createAnchorNavigationBehavior } from "./anchor-navigation.js"

const Link = dynamic(() => "a" as const)
export function OutlineLink(props: { entry: { anchor: string; text: string; level: number } }) {
  return Link({
    get href() {
      return anchorHref(props.entry.anchor)
    },
    get "data-level"() {
      return props.entry.level
    },
    get children() {
      return props.entry.text
    },
  })
}
function Indicator(props: { current: boolean; children: JSX.Element }) {
  return dynamic(() => "span" as const)({
    "aria-hidden": "true",
    get hidden() {
      return !props.current
    },
    get children() {
      return props.children
    },
  })
}
export const Outline = {
  Root: dynamic(() => "nav" as const),
  List: dynamic(() => "ol" as const),
  Item: dynamic(() => "li" as const),
  Label: OutlineLink,
  Indicator,
}

export { createScrollSpyBehavior } from "./scroll-spy.js"
