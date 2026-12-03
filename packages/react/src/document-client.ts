"use client"

import {
  createContext,
  createElement,
  Fragment,
  useContext,
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react"
import { documentAnchorId } from "@docs-sdk-dev/web/document"
import type { Identity } from "@docs-sdk-dev/core"
import type { DocumentState } from "@docs-sdk-dev/web/runtime"
import * as Parts from "./document-parts.js"
import { type Outline, type OutlineProjection } from "./outline.js"
import { portableMarkdown, portableOutline } from "./portable-document.js"
import { ScrollSpy } from "./outline-binding.js"
import { useDocument } from "./runtime.js"

type Exact = Extract<DocumentState, { status: "exact" }>
export type PublishedDocument = Exact["document"]
const Current = createContext<Exact | null>(null)
const AnchorPrefix = createContext<string | undefined>(undefined)

export function useCurrentDocument() {
  const current = useContext(Current)
  if (!current) throw new Error("Wrap this component in Document.Root.")
  return current
}

function Root({
  identity,
  fallback,
  children,
  scrollRoot,
  anchorPrefix,
  ...props
}: ComponentProps<typeof Parts.Root> & {
  identity: Identity | string
  fallback?(state: Exclude<DocumentState, Exact>): ReactNode
  anchorPrefix?: string
  scrollRoot?: RefObject<HTMLElement | null>
}): ReactNode {
  const state = useDocument(identity)
  if (state.status !== "exact") return fallback?.(state) ?? null
  return createElement(
    Current,
    { value: state },
    createElement(
      AnchorPrefix,
      { value: anchorPrefix },
      createElement(
        Parts.Root,
        { ...props, "data-docs-page": "", "data-docs-anchor-prefix": anchorPrefix },
        children,
        createElement(ScrollSpy, { scrollRoot }),
      ),
    ),
  )
}

function Title(props: Omit<ComponentProps<typeof Parts.Title>, "document">) {
  return createElement(Parts.Title, { ...props, document: useCurrentDocument().document })
}

function Description(props: Omit<ComponentProps<typeof Parts.Description>, "document">) {
  return createElement(Parts.Description, { ...props, document: useCurrentDocument().document })
}

type ReadState = { document: Exact; section?: string } & (
  { status: "read"; markdown?: string } | { status: "error"; error: unknown }
)

function Content({
  section,
  loading,
  missing,
  onError,
  render,
}: {
  section?: string
  loading?: ReactNode
  missing?: ReactNode
  onError?(error: unknown): ReactNode
  render?(markdown: string, document: PublishedDocument): ReactNode
}): ReactNode {
  const document = useCurrentDocument()
  const prefix = useContext(AnchorPrefix)
  const [result, setResult] = useState<ReadState>()
  useEffect(() => {
    let active = true
    void document.read(section).then(
      (value) => {
        if (active) setResult({ document, section, status: "read", markdown: value?.markdown })
      },
      (error: unknown) => {
        if (active) setResult({ document, section, status: "error", error })
      },
    )
    return () => {
      active = false
    }
  }, [document, section])
  if (!result || result.document !== document || result.section !== section) return loading ?? null
  if (result.status === "error") {
    if (onError) return onError(result.error)
    throw result.error
  }
  if (result.markdown === undefined) return missing ?? null
  return render
    ? render(result.markdown, document.document)
    : portableMarkdown(document.document, result.markdown, section, prefix)
}

function Section({
  children,
  ...props
}: Omit<ComponentProps<typeof Parts.Section<PublishedDocument>>, "document">) {
  const { document } = useCurrentDocument()
  const prefix = useContext(AnchorPrefix)
  return createElement(Parts.Section<PublishedDocument>, {
    ...props,
    document,
    anchorId: documentAnchorId(props.id, prefix),
    children:
      children ??
      ((section) =>
        createElement(
          Fragment,
          null,
          section.title && createElement("h2", null, section.title),
          createElement(Content, { section: section.id }),
        )),
  })
}

function Metadata(props: Omit<ComponentProps<typeof Parts.Metadata>, "document">) {
  return createElement(Parts.Metadata, { ...props, document: useCurrentDocument().document })
}

function Source(props: Omit<ComponentProps<typeof Parts.Source<PublishedDocument>>, "document">) {
  return createElement(Parts.Source<PublishedDocument>, {
    ...props,
    document: useCurrentDocument().document,
  })
}

function LastUpdated(
  props: Omit<ComponentProps<typeof Parts.LastUpdated<PublishedDocument>>, "document">,
) {
  return createElement(Parts.LastUpdated<PublishedDocument>, {
    ...props,
    document: useCurrentDocument().document,
  })
}

function EditLink(
  props: Omit<ComponentProps<typeof Parts.EditLink<PublishedDocument>>, "document">,
) {
  return createElement(Parts.EditLink<PublishedDocument>, {
    ...props,
    document: useCurrentDocument().document,
  })
}

function DocumentOutline({
  view,
  ...props
}: ComponentProps<typeof Outline.Root> & {
  view?: OutlineProjection | string
}) {
  const entries = useCurrentDocument().selectOutline(view)
  const prefix = useContext(AnchorPrefix)
  return portableOutline(entries, prefix, props)
}

export const Document = {
  Outline: DocumentOutline,
  Root,
  Title,
  Description,
  Content,
  Section,
  Metadata,
  Source,
  LastUpdated,
  EditLink,
}
