import { createElement, type ComponentProps, type ReactElement, type ReactNode } from "react"
import type { Document as CompiledDocument, Identity } from "@docs-sdk-dev/core"
import { resolveDocument, type DocsRuntime, type DocumentState } from "@docs-sdk-dev/web/runtime"
import { DocumentContent } from "./content.js"
import * as Parts from "./document-parts.js"
import { Outline, type OutlineProjection } from "./outline.js"
import { portableMarkdown, portableOutline } from "./portable-document.js"
import { ScrollSpy } from "./outline-binding.js"

export type { DocumentDetails, DocumentHeadingLevel } from "./document-parts.js"

type Exact = Extract<DocumentState, { status: "exact" }>
type RootProps = ComponentProps<typeof Parts.Root> & { trackOutline?: boolean }
type ResolvedRootProps = Omit<RootProps, "children"> & {
  runtime: DocsRuntime
  identity: Identity | string
  children(state: Exact): ReactNode
  fallback?(state: Exclude<DocumentState, Exact>): ReactNode
}

function article({ trackOutline, children, ...props }: RootProps): ReactElement {
  return createElement(
    Parts.Root,
    {
      ...props,
      ...(trackOutline && { "data-docs-page": "" as const, "data-docs-theme-scope": "" as const }),
    },
    children,
    trackOutline && createElement(ScrollSpy),
  )
}

function Root(props: RootProps | ResolvedRootProps): ReactNode {
  if (!("runtime" in props)) return article(props)
  const { runtime, identity, children, fallback, ...attributes } = props
  const state = resolveDocument(runtime, identity)
  return state.status === "exact"
    ? article({ ...attributes, children: children(state) })
    : (fallback?.(state) ?? null)
}

type ReaderContentProps = {
  reader: Exact
  section?: string
  anchorPrefix?: string
  missing?: ReactNode
  onError?(error: unknown): ReactNode
  render?(markdown: string, document: Exact["document"]): ReactNode
}

async function ReaderContent({
  reader,
  section,
  anchorPrefix,
  missing,
  onError,
  render,
}: ReaderContentProps): Promise<ReactNode> {
  let markdown: string | undefined
  try {
    markdown = (await reader.read(section))?.markdown
  } catch (error) {
    if (onError) return onError(error)
    throw error
  }
  if (markdown === undefined) return missing ?? null
  return render
    ? render(markdown, reader.document)
    : portableMarkdown(reader.document, markdown, section, anchorPrefix)
}

function Content(props: ComponentProps<typeof DocumentContent> | ReaderContentProps): ReactElement {
  return "reader" in props
    ? createElement(ReaderContent, props)
    : createElement(DocumentContent, props)
}

function Section({
  id,
  children,
  ...props
}: Omit<ComponentProps<typeof DocumentContent>, "section"> & {
  id: string
  children?: ReactNode | ((section: CompiledDocument["sections"][number]) => ReactNode)
}): ReactElement {
  return children === undefined
    ? createElement(DocumentContent, { ...props, section: id })
    : createElement(Parts.Section<CompiledDocument>, { document: props.document, id, children })
}

function DocumentOutline({
  reader,
  view,
  anchorPrefix,
  ...props
}: ComponentProps<typeof Outline.Root> & {
  reader: Exact
  view?: OutlineProjection | string
  anchorPrefix?: string
}) {
  return portableOutline(reader.selectOutline(view), anchorPrefix, props)
}

export const Document = { ...Parts, Root, Content, Section, Outline: DocumentOutline }
