import { createElement, type ComponentProps, type ReactNode } from "react"
import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"

function element<Tag extends keyof React.JSX.IntrinsicElements>(tag: Tag) {
  return (props: ComponentProps<Tag>): ReactNode => createElement(tag, props)
}

export const Heading = {
  Root({
    depth,
    anchor,
    ...props
  }: Omit<ComponentProps<"h2">, "id"> & {
    depth: 1 | 2 | 3 | 4 | 5 | 6
    anchor: string
  }): ReactNode {
    return createElement(`h${depth}`, { ...props, id: anchor })
  },
  Anchor({ anchor, ...props }: Omit<ComponentProps<"a">, "href"> & { anchor: string }): ReactNode {
    return createElement("a", { ...props, href: anchorHref(anchor) })
  },
}

export const Table = {
  Root: element("table"),
  Header: element("thead"),
  Body: element("tbody"),
  Row: element("tr"),
  Cell: element("td"),
  HeaderCell: element("th"),
}
export const TypeTable = Table

export const Callout = {
  Root(props: ComponentProps<"aside">): ReactNode {
    return createElement("aside", { role: "note", ...props })
  },
  Title: element("strong"),
  Content: element("div"),
}
export const Steps = { Root: element("ol"), Item: element("li"), Title: element("strong") }
export const Cards = { Root: element("ul"), Item: element("li"), Link: element("a") }
export const FileList = {
  Root: element("ul"),
  Node: element("li"),
  Branch: element("details"),
  Label: element("summary"),
  Children: element("ul"),
}
export const Media = {
  Root: element("figure"),
  Caption: element("figcaption"),
  Image: element("img"),
  Audio: element("audio"),
  Video: element("video"),
}
export const Reference = { Link: element("a") }
