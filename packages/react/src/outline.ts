import { createElement, type ComponentProps, type ReactNode } from "react"
import type { OutlineItem } from "@docs-sdk-dev/core"
import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"

export {
  defineOutline,
  semanticOutline,
  outlineTree,
  type OutlineBranch,
  type OutlineEntry,
  type OutlineView,
  type OutlineProjection,
  outlineViews,
} from "@docs-sdk-dev/reader"
export { createAnchorNavigationBehavior } from "@docs-sdk-dev/web/anchor-navigation"
export {
  createOutlineBehavior,
  createScrollSpyBehavior,
  mountDocumentOutline,
} from "@docs-sdk-dev/web/scroll-spy"
export { ScrollSpy, useOutline } from "./outline-binding.js"

function Root(props: ComponentProps<"nav">) {
  return createElement("nav", { "aria-label": "On this page", ...props, "data-docs-toc": "" })
}

function List(props: ComponentProps<"ol">) {
  return createElement("ol", props)
}

function Item(props: ComponentProps<"li">) {
  return createElement("li", props)
}

export function OutlineLink({
  entry,
  target,
  current,
  children,
  ...props
}: Omit<ComponentProps<"a">, "href"> & {
  entry: OutlineItem
  target?: string
  current?: boolean
}) {
  const anchor: ComponentProps<"a"> & {
    href: string
    "data-level": OutlineItem["level"]
    "data-docs-outline-anchor"?: string
  } = {
    "data-level": entry.level,
    hidden: entry.hidden,
    "data-docs-outline-anchor": target && target !== entry.anchor ? entry.anchor : undefined,
    "aria-current": current ? "location" : undefined,
    ...props,
    href: anchorHref(target ?? entry.anchor),
  }
  return createElement("a", anchor, children ?? entry.text)
}

function Indicator({
  current,
  children,
  ...props
}: ComponentProps<"span"> & { current: boolean; children: ReactNode }) {
  return createElement("span", { ...props, "aria-hidden": true, hidden: !current }, children)
}

export const Outline = { Root, List, Item, Label: OutlineLink, Indicator }
