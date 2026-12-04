"use client"

import {
  createContext,
  createElement,
  Fragment,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react"
import {
  documentAnchorId,
  documentSurface,
  readDocumentBody,
  type DocumentSurface,
  type SurfaceIslandRegistry,
} from "@docs-sdk-dev/web/document"
import { useIslands } from "./island-effects.js"
import { useIslandContext } from "./context.js"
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

export type DocumentRootProps = Parameters<typeof Root>[0]

function Root({
  identity,
  fallback,
  children,
  scrollRoot,
  anchorPrefix,
  surface,
  activeAnchor,
  onAnchor,
  ...props
}: ComponentProps<typeof Parts.Root> & {
  identity: Identity | string
  fallback?(state: Exclude<DocumentState, Exact>): ReactNode
  anchorPrefix?: string
  scrollRoot?: RefObject<HTMLElement | null>
  surface?: DocumentSurface
  activeAnchor?: string
  onAnchor?(anchor: string): void
}): ReactNode {
  const id = useId()
  const model = documentSurface(surface)
  const prefix = anchorPrefix ?? (model.local ? "docs-" + id : undefined)
  const state = useDocument(identity)
  if (state.status !== "exact") return fallback?.(state) ?? null
  return createElement(
    Current,
    { value: state },
    createElement(
      AnchorPrefix,
      { value: prefix },
      createElement(
        Parts.Root,
        {
          ...props,
          "data-docs-page": "",
          "data-docs-anchor-prefix": prefix,
          "data-docs-local": model.local ? "" : undefined,
          "data-docs-surface": model.kind,
          "data-docs-target-anchor": activeAnchor,
          style:
            model.kind === "panel"
              ? { maxBlockSize: "min(70dvh, 40rem)", overflow: "auto", ...props.style }
              : props.style,
        },
        children,
        createElement(ScrollSpy, { scrollRoot, navigated: onAnchor }),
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

type Body = NonNullable<Awaited<ReturnType<typeof readDocumentBody>>>
type CompiledBody = Extract<Body, { kind: "compiled" }>
function RenderCompiledBody({
  sections,
  registry,
}: CompiledBody & { registry?: SurfaceIslandRegistry }) {
  const root = useRef<HTMLDivElement>(null)
  const context = useIslandContext()
  const options = useMemo(
    () => ({
      context:
        context &&
        ((name: string, wrapper: HTMLElement, signal: AbortSignal) =>
          context(name, undefined, signal, {
            section: wrapper.closest<HTMLElement>("[data-docs-context-section]")?.dataset
              .docsContextSection,
          })),
      portalRoot: (wrapper: HTMLElement) => wrapper.closest("[data-docs-page]") ?? wrapper,
    }),
    [context, sections],
  )
  useIslands(root, registry, options)
  return createElement(
    "div",
    { ref: root, className: "prose" },
    sections.map(({ id, section, title, html }) =>
      createElement(
        "section",
        {
          key: id,
          id,
          "data-docs-context-section": section,
          "aria-labelledby": title ? id + "-heading" : undefined,
        },
        title && createElement("h2", { id: id + "-heading" }, title),
        createElement("div", { dangerouslySetInnerHTML: { __html: html } }),
      ),
    ),
  )
}

type ReadState = { document: Exact; section?: string } & (
  { status: "read"; body?: Body } | { status: "error"; error: unknown }
)

export type DocumentContentProps = Parameters<typeof Content>[0]

function Content({
  section,
  format,
  registry,
  loading,
  missing,
  onError,
  render,
}: {
  section?: string
  format?: "auto" | "markdown"
  registry?: SurfaceIslandRegistry
  loading?: ReactNode
  missing?: ReactNode
  onError?(error: unknown, retry: () => void): ReactNode
  render?(markdown: string, document: PublishedDocument): ReactNode
}): ReactNode {
  const document = useCurrentDocument()
  const prefix = useContext(AnchorPrefix)
  const [result, setResult] = useState<ReadState>()
  const [attempt, setAttempt] = useState(0)
  const retry = () => {
    setResult(undefined)
    setAttempt((value) => value + 1)
  }
  useEffect(() => {
    const lifetime = new AbortController()
    void readDocumentBody(document, {
      section,
      prefix,
      format: render ? "markdown" : format,
      signal: lifetime.signal,
    }).then(
      (body) => {
        if (!lifetime.signal.aborted) setResult({ document, section, status: "read", body })
      },
      (error: unknown) => {
        if (!lifetime.signal.aborted) setResult({ document, section, status: "error", error })
      },
    )
    return () => lifetime.abort()
  }, [document, section, prefix, format, !!render, attempt])
  if (!result || result.document !== document || result.section !== section) return loading ?? null
  if (result.status === "error") {
    if (onError) return onError(result.error, retry)
    throw result.error
  }
  if (!result.body) return missing ?? null
  if (result.body.kind === "compiled")
    return createElement(RenderCompiledBody, { ...result.body, registry })
  return render
    ? render(result.body.markdown, document.document)
    : portableMarkdown(document.document, result.body.markdown, section, prefix)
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
