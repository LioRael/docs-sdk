import { createEffect, createSignal, merge } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"

import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"
import { createOutlineBehavior } from "@docs-sdk-dev/web/scroll-spy"

export { createAnchorNavigationBehavior } from "@docs-sdk-dev/web/anchor-navigation"

const Link = dynamic(() => "a" as const)
export function OutlineLink(props: {
  entry: { anchor: string; text: string; level: number; hidden?: boolean }
  target?: string
  current?: boolean
  children?: JSX.Element
}) {
  return Link({
    get href() {
      return anchorHref(props.target ?? props.entry.anchor)
    },
    get "data-docs-outline-anchor"() {
      return props.target && props.target !== props.entry.anchor ? props.entry.anchor : undefined
    },
    get "data-level"() {
      return props.entry.level
    },
    get hidden() {
      return props.entry.hidden
    },
    get "aria-current"() {
      return props.current ? "location" : undefined
    },
    get children() {
      return props.children ?? props.entry.text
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
const Nav = dynamic(() => "nav" as const)
function Root(props: JSX.HTMLAttributes<HTMLElement>) {
  return Nav(merge({ "aria-label": "On this page" }, props, { "data-docs-toc": "" }))
}
export const Outline = {
  Root,
  List: dynamic(() => "ol" as const),
  Item: dynamic(() => "li" as const),
  Label: OutlineLink,
  Indicator,
}

export {
  createOutlineBehavior,
  createScrollSpyBehavior,
  mountDocumentOutline,
} from "@docs-sdk-dev/web/scroll-spy"
export {
  defineOutline,
  semanticOutline,
  outlineTree,
  type OutlineBranch,
  type OutlineEntry,
  type OutlineProjection,
  type OutlineView,
  outlineViews,
} from "@docs-sdk-dev/reader"

export function createOutlineBinding(
  marker: () => HTMLElement | undefined,
  options: {
    scrollRoot?: HTMLElement
    onChange?(anchor: string | undefined): void
    navigated?(anchor: string): void
  } = {},
) {
  const [active, setActive] = createSignal<string>()
  createEffect(
    () => [marker(), options.scrollRoot] as const,
    ([element, scrollRoot]) => {
      const surface = element?.closest<HTMLElement>("[data-docs-page]")
      if (!surface) return
      const lifetime = new AbortController()
      const binding = createOutlineBehavior(surface, {
        scrollRoot,
        signal: lifetime.signal,
        onChange: (anchor) => {
          setActive(anchor)
          options.onChange?.(anchor)
        },
        navigated: (anchor) => options.navigated?.(anchor),
      })
      setActive(binding.current())
      return () => lifetime.abort()
    },
  )
  return active
}

export function ScrollSpy(props: Parameters<typeof createOutlineBinding>[1] = {}) {
  const [marker, setMarker] = createSignal<HTMLElement>()
  createOutlineBinding(marker, props)
  return dynamic(() => "span" as const)({ ref: setMarker, hidden: true })
}
