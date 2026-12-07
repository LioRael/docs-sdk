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
import { labelsFor } from "@docs-sdk-dev/web/labels"
import type { ThemeContent } from "@docs-sdk-dev/web/renderers"
import { surfaceMarkup } from "./surface-markup.js"
import { readingContextSurface } from "@docs-sdk-dev/web/context-bridge"
import { useIslands } from "./island-effects.js"
import { ContextSurface, useIslandContext, type ContextSurfaceProps } from "./context.js"
import type { Identity } from "@docs-sdk-dev/core"
import type { DocumentState, ResolvedDocument } from "@docs-sdk-dev/web/runtime"
import * as Parts from "./document-parts.js"
import { type Outline, type OutlineProjection } from "./outline.js"
import { portableMarkdown, portableOutline } from "./portable-document.js"
import { ScrollSpy } from "./outline-binding.js"
import { useDocument } from "./runtime.js"

type Exact = Extract<DocumentState, { status: "exact" }>
export type PublishedDocument = Exact["document"]
type SelectedDocument = ResolvedDocument & { status: "exact" | "fallback" }
const Current = createContext<SelectedDocument | null>(null)
const Frame = createContext<{ prefix?: string; surface: "page" | "embedded" }>({
  surface: "embedded",
})

export function useCurrentDocument() {
  const current = useContext(Current)
  if (!current) throw new Error("Wrap this component in Document.Root.")
  return current
}

export type DocumentRootProps = Parameters<typeof Root>[0]

type DocumentFrameProps = ComponentProps<typeof Parts.Root> & {
  anchorPrefix?: string
  scrollRoot?: RefObject<HTMLElement | null>
  surface?: DocumentSurface
  activeAnchor?: string
  persistence?: ContextSurfaceProps["persistence"]
  urlSync?: boolean
  onAnchor?(anchor: string): void
}

type IdentityRootProps = DocumentFrameProps & {
  identity: Identity | string
  fallback?(state: Exclude<DocumentState, Exact>): ReactNode
}

function Root(
  props: IdentityRootProps | (DocumentFrameProps & { page: SelectedDocument }),
): ReactNode {
  if ("page" in props) {
    const { page, ...frame } = props
    return createElement(ResolvedDocumentRoot, { ...frame, state: page })
  }
  return createElement(IdentityRoot, props)
}

function IdentityRoot({ identity, fallback, ...props }: IdentityRootProps): ReactNode {
  const state = useDocument(identity)
  if (state.status !== "exact") return fallback?.(state) ?? null
  return createElement(ResolvedDocumentRoot, { ...props, state })
}

function ResolvedDocumentRoot({
  state,
  children,
  scrollRoot,
  anchorPrefix,
  surface,
  activeAnchor,
  onAnchor,
  persistence,
  urlSync,
  ...props
}: DocumentFrameProps & { state: SelectedDocument }): ReactNode {
  const id = useId()
  const model = documentSurface(surface)
  const prefix = anchorPrefix ?? (model.local ? "docs-" + id : undefined)
  const context = useMemo(() => {
    const contract = state.readContext()
    return (
      contract && {
        ...readingContextSurface(contract, state.reading),
        bindings: state.readContextBindings(),
      }
    )
  }, [state])
  const content = createElement(
    Current,
    { value: state },
    createElement(
      Frame,
      { value: { prefix, surface: model.layout } },
      createElement(
        Parts.Root,
        {
          ...props,
          "data-docs-page": "",
          "data-docs-theme-scope": "",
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
  return context
    ? createElement(ContextSurface, {
        ...context,
        identity: state.document.identity,
        edition: state.document.identity.dimensions,
        persistence,
        urlSync: urlSync ?? !model.local,
        children: content,
      })
    : content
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
  theme,
}: CompiledBody & { registry?: SurfaceIslandRegistry; theme?: ThemeContent<ReactNode> }) {
  const { locale } = useCurrentDocument()
  const { surface } = useContext(Frame)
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
    }),
    [context, sections, theme],
  )
  useIslands(root, registry, options)
  return createElement(
    "div",
    { ref: root, className: "prose" },
    sections.map(({ id, section, title, html, render }) => {
      const rendered =
        theme && render?.(theme, surfaceMarkup, { locale, surface, labels: labelsFor(locale) })
      return createElement(
        "section",
        {
          key: id,
          id,
          "data-docs-context-section": section,
          "aria-labelledby": title ? id + "-heading" : undefined,
        },
        title && createElement("h2", { id: id + "-heading" }, title),
        rendered
          ? createElement("div", null, rendered.body)
          : createElement("div", { dangerouslySetInnerHTML: { __html: html } }),
      )
    }),
  )
}

type ReadState = { document: SelectedDocument; section?: string } & (
  { status: "read"; body?: Body } | { status: "error"; error: unknown }
)

export type DocumentContentProps = Parameters<typeof Content>[0]

function Content({
  section,
  format,
  registry,
  theme,
  loading,
  missing,
  onError,
  render,
}: {
  section?: string
  format?: "auto" | "markdown"
  registry?: SurfaceIslandRegistry
  theme?: ThemeContent<ReactNode>
  loading?: ReactNode
  missing?: ReactNode
  onError?(error: unknown, retry: () => void): ReactNode
  render?(markdown: string, document: PublishedDocument): ReactNode
}): ReactNode {
  const document = useCurrentDocument()
  const { prefix } = useContext(Frame)
  const renderPlan = !!(theme?.renderers || theme?.profiles)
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
      renderPlan,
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
  }, [document, section, prefix, format, !!render, renderPlan, attempt])
  if (!result || result.document !== document || result.section !== section) return loading ?? null
  if (result.status === "error") {
    if (onError) return onError(result.error, retry)
    throw result.error
  }
  if (!result.body) return missing ?? null
  if (result.body.kind === "compiled")
    return createElement(RenderCompiledBody, { ...result.body, registry, theme })
  return render
    ? render(result.body.markdown, document.document)
    : portableMarkdown(document.document, result.body.markdown, section, prefix)
}

function Section({
  children,
  ...props
}: Omit<ComponentProps<typeof Parts.Section<PublishedDocument>>, "document">) {
  const { document } = useCurrentDocument()
  const { prefix } = useContext(Frame)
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
  const { prefix } = useContext(Frame)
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
