import { createElement, Fragment, type ReactNode } from "react"
import {
  presentationLinkHost,
  type PresentationLink,
  type PresentationValue,
  type ResolvedPresentationItem,
} from "@docs-sdk-dev/web/document"
import type { PresentationItemProps, ThemePresentation } from "@docs-sdk-dev/web/theme"

const githubPath =
  "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"

export interface PresentationRenderOptions {
  document: PresentationItemProps<ReactNode>["document"]
  locale: string
  labels?: PresentationItemProps<ReactNode>["labels"]
  renderers?: ThemePresentation<ReactNode>["renderers"]
  icon?(name: string): ReactNode
  section?(id: string): ReactNode
}

function builtInIcon(name: string) {
  return name === "github"
    ? createElement(
        "svg",
        { "aria-hidden": true, viewBox: "0 0 16 16", width: 14, height: 14 },
        createElement("path", { fill: "currentColor", fillRule: "evenodd", d: githubPath }),
      )
    : undefined
}

const externalMark = () =>
  createElement(
    "svg",
    {
      "aria-hidden": true,
      "data-docs-presentation-external": "",
      width: 12,
      height: 12,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    createElement("path", { d: "M7 17 17 7M7 7h10v10" }),
  )

function anchor(link: PresentationLink, options: PresentationRenderOptions, host = false) {
  const icon = link.icon ? (options.icon?.(link.icon) ?? builtInIcon(link.icon)) : undefined
  const hostname = host ? presentationLinkHost(link) : undefined
  return createElement(
    "a",
    {
      href: link.href,
      target: link.external ? "_blank" : undefined,
      rel: link.external ? "noreferrer" : undefined,
      title: link.description,
      "data-docs-presentation-link": "",
    },
    icon && createElement("span", { "data-docs-presentation-icon": "" }, icon),
    createElement("span", null, link.label),
    hostname && createElement("span", { "data-docs-presentation-host": "" }, hostname),
    link.external && externalMark(),
  )
}

function value(item: PresentationValue, options: PresentationRenderOptions): ReactNode {
  if (item.kind === "text") return item.text
  if (item.kind === "link") return anchor(item.link, options)
  return createElement(
    "span",
    { "data-docs-presentation-values": "" },
    item.values.map((entry, index) => createElement("span", { key: index }, value(entry, options))),
  )
}

/** The built-in rendering of one item, shared markup with the Solid renderer. */
export function presentationContent(
  item: ResolvedPresentationItem,
  options: PresentationRenderOptions,
): ReactNode {
  const content = item.content
  switch (content.kind) {
    case "links":
      return createElement(
        "ul",
        { "data-docs-presentation-links": item.variant },
        content.links.map((link, index) =>
          createElement("li", { key: index }, anchor(link, options, item.variant === "list")),
        ),
      )
    case "properties":
      return createElement(
        "dl",
        {
          "data-docs-presentation-properties": "",
          "data-slot": item.id === "metadata" ? "docs-metadata" : undefined,
        },
        content.properties.map((property, index) =>
          createElement(
            "div",
            { key: index },
            createElement("dt", null, property.label),
            createElement("dd", null, value(property.value, options)),
          ),
        ),
      )
    case "tags":
      return createElement(
        "ul",
        { "data-docs-presentation-tags": "" },
        content.tags.map((tag, index) => createElement("li", { key: index }, tag)),
      )
    case "text":
      return createElement("p", { "data-docs-presentation-text": "" }, content.text)
    case "section":
      return options.section?.(content.section) ?? null
    case "data":
      return null
  }
}

export function PresentationItem({
  item,
  options,
}: {
  item: ResolvedPresentationItem
  options: PresentationRenderOptions
}): ReactNode {
  const renderer = options.renderers?.[item.variant] ?? options.renderers?.[item.id]
  const builtIn = presentationContent(item, options)
  return createElement(
    "div",
    {
      className: "docs-presentation-item",
      "data-docs-presentation-item": item.id,
      "data-docs-presentation-variant": item.variant,
    },
    item.label && createElement("p", { "data-docs-presentation-label": "" }, item.label),
    renderer
      ? createElement(renderer, {
          item,
          document: options.document,
          locale: options.locale,
          labels: options.labels,
          children: builtIn,
        })
      : builtIn,
  )
}

/** Render the items of one region in order, or nothing when the region has none. */
export function PresentationRegion({
  region,
  items,
  options,
}: {
  region: string
  items: readonly ResolvedPresentationItem[]
  options: PresentationRenderOptions
}): ReactNode {
  if (!items.length) return null
  return createElement(
    "div",
    { className: "docs-presentation", "data-docs-presentation": region },
    createElement(
      Fragment,
      null,
      items.map((item) => createElement(PresentationItem, { key: item.id, item, options })),
    ),
  )
}
