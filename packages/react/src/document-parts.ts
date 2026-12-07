import {
  createElement,
  Fragment,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
} from "react"
import type { Provenance } from "@docs-sdk-dev/core"
import {
  documentEditHref,
  documentMetadataEntries,
  documentSection,
  documentSources,
  documentUpdated,
  metadataLabel,
  sourceLabel,
  type DocumentDetails,
} from "@docs-sdk-dev/web/document"

export type { DocumentDetails } from "@docs-sdk-dev/web/document"
export type DocumentHeadingLevel = 1 | 2 | 3 | 4 | 5 | 6

export function Root(
  props: ComponentPropsWithoutRef<"article"> & {
    "data-docs-page"?: ""
    "data-docs-theme-scope"?: ""
    "data-docs-anchor-prefix"?: string
    "data-docs-local"?: ""
    "data-docs-surface"?: string
    "data-docs-target-anchor"?: string
  },
): ReactElement<typeof props> {
  return createElement("article", props)
}

export function Title({
  document,
  level = 1,
  ...props
}: ComponentPropsWithoutRef<"h1"> & {
  document: Pick<DocumentDetails, "title">
  level?: DocumentHeadingLevel
}): ReactElement<ComponentPropsWithoutRef<"h1">> {
  return createElement(`h${level}`, props, props.children ?? document.title)
}

export function Description({
  document,
  ...props
}: ComponentPropsWithoutRef<"p"> & {
  document: Pick<DocumentDetails, "description">
}): ReactElement<ComponentPropsWithoutRef<"p">> | null {
  const text = props.children ?? document.description
  return text == null || text === "" ? null : createElement("p", props, text)
}

export function Section<D extends DocumentDetails>({
  document,
  id,
  anchorId = id,
  children,
  ...props
}: Omit<ComponentPropsWithoutRef<"section">, "children"> & {
  document: D
  id: string
  anchorId?: string
  children?: ReactNode | ((section: D["sections"][number]) => ReactNode)
}): ReactElement<ComponentPropsWithoutRef<"section">> | null {
  const section = documentSection(document, id)
  if (!section) return null
  const headingId = section.title ? anchorId + "-heading" : undefined
  return createElement(
    "section",
    { "aria-labelledby": children === undefined ? headingId : undefined, ...props, id: anchorId },
    typeof children === "function"
      ? children(section)
      : (children ?? (section.title && createElement("h2", { id: headingId }, section.title))),
  )
}

export function Metadata({
  document,
  fields,
  render,
  ...props
}: ComponentPropsWithoutRef<"dl"> & {
  document: Pick<DocumentDetails, "meta" | "showMetadata">
  fields?: readonly string[]
  render?(key: string, value: unknown): ReactNode
}): ReactElement<ComponentPropsWithoutRef<"dl">> | null {
  const entries = documentMetadataEntries(document, fields)
  return entries.length
    ? createElement(
        "dl",
        { "data-slot": "docs-metadata", ...props },
        entries.map(([key, value]) =>
          createElement(
            Fragment,
            { key },
            createElement("dt", null, key),
            createElement("dd", null, render ? render(key, value) : metadataLabel(value)),
          ),
        ),
      )
    : null
}

export function Source<D extends DocumentDetails>({
  document,
  section,
  href,
  label = sourceLabel,
  ...props
}: ComponentPropsWithoutRef<"ul"> & {
  document: D
  section?: string
  href?(source: Provenance, document: D): string | undefined
  label?(source: Provenance): string
}): ReactElement<ComponentPropsWithoutRef<"ul">> {
  return createElement(
    "ul",
    props,
    documentSources(document, section).map((source, key) => {
      const url = href?.(source, document)
      return createElement(
        "li",
        { key },
        url ? createElement("a", { href: url }, label(source)) : label(source),
      )
    }),
  )
}

export function LastUpdated<D extends DocumentDetails>({
  document,
  when,
  format,
  ...props
}: ComponentPropsWithoutRef<"time"> & {
  document: D
  when?(document: D): Date | string | undefined
  format?(date: Date): string
}): ReactElement<ComponentPropsWithoutRef<"time">> | null {
  const date = documentUpdated(document, when)
  return date
    ? createElement(
        "time",
        { ...props, dateTime: date.toISOString() },
        format?.(date) ?? date.toISOString(),
      )
    : null
}

export function EditLink<D extends DocumentDetails>({
  document,
  href,
  ...props
}: Omit<ComponentPropsWithoutRef<"a">, "href"> & {
  document: D
  href(source: string, document: D): string | undefined
}): ReactElement<ComponentPropsWithoutRef<"a">> | null {
  const url = documentEditHref(document, href)
  return url ? createElement("a", { ...props, href: url }) : null
}
