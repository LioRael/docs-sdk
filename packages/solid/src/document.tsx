import {
  createComponent,
  createContext,
  createMemo,
  createUniqueId,
  createSignal,
  createEffect,
  onCleanup,
  For,
  Loading,
  Show,
  useContext,
  type Accessor,
} from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import type { Identity, Provenance } from "@docs-sdk-dev/core"
import {
  anchoredMarkdown,
  documentAnchorId,
  documentEditHref,
  documentMetadataEntries,
  documentSection,
  documentSources,
  documentUpdated,
  documentSurface,
  readDocumentBody,
  type DocumentSurface,
  type SurfaceIslandRegistry,
  metadataLabel,
  outlineLayout,
  type OutlineLayout,
  sourceLabel,
} from "@docs-sdk-dev/web/document"
import { labelsFor } from "@docs-sdk-dev/web/labels"
import type { ThemeContent } from "@docs-sdk-dev/web/renderers"
import { surfaceMarkup } from "./surface-markup.js"
import type { ResolvedDocument } from "@docs-sdk-dev/web/runtime"
import { createBrowserContextBridge, readingContextSurface } from "@docs-sdk-dev/web/context-bridge"
import {
  createBrowserPersistence,
  type BrowserPersistenceOptions,
} from "@docs-sdk-dev/web/persistence"
import { useDocument, type DocumentState } from "./runtime.js"
import { DocumentSectionFrame } from "./document-section.js"
import { Outline, ScrollSpy, type OutlineProjection } from "./outline.js"
import { PresentationItem, PresentationRegion } from "./presentation.js"
export {
  PresentationItem,
  PresentationRegion,
  presentationContent,
  type PresentationRenderOptions,
} from "./presentation.js"

type Exact = Extract<DocumentState, { status: "exact" }>
export type PublishedDocument = Exact["document"]
type Section = PublishedDocument["sections"][number]
type SelectedDocument = ResolvedDocument & { status: "exact" | "fallback" }
const Current = createContext<Accessor<SelectedDocument>>()
export type DocumentRootProps = Parameters<typeof Root>[0]

const Frame = createContext<Accessor<{ prefix?: string; surface: "page" | "embedded" }>>(() => ({
  surface: "embedded",
}))

export function useCurrentDocument() {
  return useContext(Current)
}

type DocumentFrameProps = {
  children: JSX.Element
  anchorPrefix?: string
  scrollRoot?: HTMLElement
  surface?: DocumentSurface
  activeAnchor?: string
  onAnchor?(anchor: string): void
}

type IdentityRootProps = DocumentFrameProps & {
  identity: Identity | string
  fallback?(state: Exclude<DocumentState, Exact>): JSX.Element
}

function Root(props: IdentityRootProps | (DocumentFrameProps & { page: SelectedDocument })) {
  if ("page" in props)
    return (
      <ResolvedDocumentRoot
        state={props.page}
        anchorPrefix={props.anchorPrefix}
        scrollRoot={props.scrollRoot}
        surface={props.surface}
        activeAnchor={props.activeAnchor}
        onAnchor={props.onAnchor}
      >
        {props.children}
      </ResolvedDocumentRoot>
    )
  return <IdentityRoot {...props} />
}

function IdentityRoot(props: IdentityRootProps) {
  const state = useDocument(() => props.identity)
  const exact = () => {
    const result = state()
    return result.status === "exact" ? result : undefined
  }
  const fallback = () => {
    const result = state()
    return result.status !== "exact" && props.fallback?.(result)
  }
  return (
    <Show when={exact()} fallback={fallback()} keyed>
      {(result) => (
        <ResolvedDocumentRoot
          state={result}
          anchorPrefix={props.anchorPrefix}
          scrollRoot={props.scrollRoot}
          surface={props.surface}
          activeAnchor={props.activeAnchor}
          onAnchor={props.onAnchor}
        >
          {props.children}
        </ResolvedDocumentRoot>
      )}
    </Show>
  )
}

function ResolvedDocumentRoot(props: DocumentFrameProps & { state: SelectedDocument }) {
  const id = createUniqueId()
  const selected = createMemo(() => props.state)
  const surface = () => documentSurface(props.surface)
  const prefix = () => props.anchorPrefix ?? (surface().local ? "docs-" + id : undefined)
  const frame = createMemo(() => ({ prefix: prefix(), surface: surface().layout }))
  return (
    <Current value={selected}>
      <Frame value={frame}>
        <article
          data-docs-page=""
          data-docs-theme-scope=""
          data-docs-anchor-prefix={prefix()}
          data-docs-local={surface().local ? "" : undefined}
          data-docs-target-anchor={props.activeAnchor}
          data-docs-surface={surface().kind}
          style={
            surface().kind === "panel"
              ? { "max-block-size": "min(70dvh, 40rem)", overflow: "auto" }
              : undefined
          }
        >
          {props.children}
          <ScrollSpy
            navigated={(anchor) => props.onAnchor?.(anchor)}
            scrollRoot={props.scrollRoot}
          />
        </article>
      </Frame>
    </Current>
  )
}

function Title(props: { level?: 1 | 2 | 3 | 4 | 5 | 6 } = {}) {
  const state = useCurrentDocument()
  return dynamic(() => `h${props.level ?? 1}` as const)({
    get children() {
      return state().document.title
    },
  })
}
function Description() {
  const state = useCurrentDocument()
  return (
    <Show when={state().document.description}>
      <p>{state().document.description}</p>
    </Show>
  )
}

function CompiledBody(props: {
  sections: Extract<
    NonNullable<Awaited<ReturnType<typeof readDocumentBody>>>,
    { kind: "compiled" }
  >["sections"]
  registry?: SurfaceIslandRegistry
  theme?: ThemeContent<JSX.Element>
  page: SelectedDocument
  persistence?: BrowserPersistenceOptions
  urlSync?: boolean
}) {
  const frame = useContext(Frame)
  const [element, setElement] = createSignal<HTMLElement>()
  createEffect(
    () =>
      [
        element(),
        props.registry,
        props.sections,
        props.theme,
        props.page,
        props.persistence,
        props.urlSync,
      ] as const,
    ([root, registry, , , page, persistenceOptions, urlSync]) => {
      if (!root?.querySelector("[data-docs-island], [data-docs-scope]")) return
      const lifetime = new AbortController()
      void import("./islands.js")
        .then(({ mountContentIslands }) => {
          if (lifetime.signal.aborted) return
          const persistence =
            persistenceOptions &&
            createBrowserPersistence({
              ...persistenceOptions,
              defer: true,
            })
          if (persistence)
            lifetime.signal.addEventListener("abort", () => persistence.dispose(), { once: true })
          const contract = page.readContext()
          const context = contract && readingContextSurface(contract, page.reading)
          const session =
            context &&
            createBrowserContextBridge(context.contract, {
              values: context.snapshot.values,
              requested: context.snapshot.requested,
              signal: lifetime.signal,
              edition: page.document.identity.dimensions,
              identity: { scope: page.document.identity.scope, document: page.document.identity },
              urlSync: urlSync === true,
              bindings: page.readContextBindings(),
              persistence,
            })
          mountContentIslands(root, registry ?? {}, {
            signal: lifetime.signal,
            contextValues: session?.bridge.contentValues,
            context: session
              ? (name, wrapper, signal) =>
                  session.bridge(name, undefined, signal, {
                    section: wrapper.closest<HTMLElement>("[data-docs-context-section]")?.dataset
                      .docsContextSection,
                  })
              : undefined,
          })
          if (persistence) void persistence.restore()
        })
        .catch((error: unknown) => {
          if (!lifetime.signal.aborted)
            console.error("Could not start documentation islands.", error)
        })
      return () => lifetime.abort()
    },
  )
  return dynamic(() => "div" as const)({
    ref: setElement,
    class: "prose",
    get children() {
      return For({
        get each() {
          return props.sections
        },
        children: ({ id, section, title, html, render }) =>
          DocumentSectionFrame({
            id,
            title,
            contextSection: section,
            get children() {
              const theme = props.theme
              const { locale } = props.page
              const rendered =
                theme &&
                render?.(theme, surfaceMarkup, {
                  locale,
                  surface: frame().surface,
                  labels: labelsFor(locale),
                })
              return dynamic(() => "div" as const)(
                rendered ? { children: rendered.body } : { innerHTML: html },
              )
            },
          }),
      })
    },
  })
}

export type DocumentContentProps = NonNullable<Parameters<typeof Content>[0]>

function Content(
  props: {
    section?: string
    format?: "auto" | "markdown"
    registry?: SurfaceIslandRegistry
    theme?: ThemeContent<JSX.Element>
    persistence?: BrowserPersistenceOptions
    urlSync?: boolean
    loading?: JSX.Element
    missing?: JSX.Element
    onError?(error: unknown, retry: () => void): JSX.Element
    render?(markdown: string, page: PublishedDocument): JSX.Element
  } = {},
) {
  const state = useCurrentDocument()
  const frame = useContext(Frame)
  const prefix = () => frame().prefix
  const [attempt, setAttempt] = createSignal(0)
  const retry = () => setAttempt((value) => value + 1)
  const read = createMemo(() => {
    attempt()
    const document = state()
    const lifetime = new AbortController()
    onCleanup(() => lifetime.abort())
    return readDocumentBody(document, {
      section: props.section,
      prefix: prefix(),
      format: props.render ? "markdown" : props.format,
      renderPlan: !!(props.theme?.renderers || props.theme?.profiles),
      signal: lifetime.signal,
    }).then(
      (result) => ({ document: document.document, result }),
      (error: unknown) => ({ error }),
    )
  })
  return createComponent(Loading, {
    get fallback() {
      return props.loading
    },
    get children() {
      const result = read()
      if ("error" in result) {
        if (props.onError) return props.onError(result.error, retry)
        throw result.error
      }
      if (!result.result) return props.missing
      if (result.result.kind === "compiled") {
        const { sections } = result.result
        return createComponent(CompiledBody, {
          sections,
          get page() {
            return state()
          },
          get registry() {
            return props.registry
          },
          get theme() {
            return props.theme
          },
          get persistence() {
            return props.persistence
          },
          get urlSync() {
            return props.urlSync
          },
        })
      }
      const { markdown } = result.result
      return props.render
        ? props.render(markdown, result.document)
        : dynamic(() => "pre" as const)({
            get children() {
              return For({
                each: anchoredMarkdown(result.document, markdown, props.section),
                children: ({ text, anchors }) => [
                  ...anchors.map((anchor) =>
                    dynamic(() => "span" as const)({
                      get id() {
                        return documentAnchorId(anchor, prefix())
                      },
                    }),
                  ),
                  text,
                ],
              })
            },
          })
    },
  })
}
function DocumentSection(props: { id: string; children?(section: Section): JSX.Element }) {
  const state = useCurrentDocument()
  const frame = useContext(Frame)
  const prefix = () => frame().prefix
  const section = () => documentSection(state().document, props.id)
  return Show({
    get when() {
      return section()
    },
    get children() {
      return dynamic(() => "section" as const)({
        get id() {
          return documentAnchorId(section()!.id, prefix())
        },
        get "aria-labelledby"() {
          return !props.children && section()!.title
            ? documentAnchorId(section()!.id, prefix()) + ":title"
            : undefined
        },
        get children() {
          return props.children
            ? props.children(section()!)
            : [
                section()!.title &&
                  dynamic(() => "h2" as const)({
                    get id() {
                      return documentAnchorId(section()!.id, prefix()) + ":title"
                    },
                    get children() {
                      return section()!.title
                    },
                  }),
                Content({
                  get section() {
                    return section()!.id
                  },
                }),
              ]
        },
      })
    },
  })
}
function Metadata(
  props: {
    document?: Pick<PublishedDocument, "meta" | "showMetadata">
    fields?: readonly string[]
    render?(key: string, value: unknown): JSX.Element
  } = {},
) {
  const state = props.document === undefined ? useCurrentDocument() : undefined
  const entries = createMemo(() => {
    const document = props.document ?? state?.().document
    return document ? documentMetadataEntries(document, props.fields) : []
  })
  return (
    <Show when={entries().length > 0}>
      <dl data-slot="docs-metadata">
        {entries().map(([key, value]) => (
          <>
            <dt>{key}</dt>
            <dd>{props.render ? props.render(key, value) : metadataLabel(value)}</dd>
          </>
        ))}
      </dl>
    </Show>
  )
}

function Source(
  props: {
    section?: string
    href?(source: Provenance, page: PublishedDocument): string | undefined
    label?(source: Provenance): string
  } = {},
) {
  const state = useCurrentDocument()
  return (
    <ul>
      {(() => {
        const page = state().document
        return documentSources(page, props.section).map((source) => {
          const href = props.href?.(source, page)
          const label = props.label?.(source) ?? sourceLabel(source)
          return <li>{href ? <a href={href}>{label}</a> : label}</li>
        })
      })()}
    </ul>
  )
}

function LastUpdated(
  props: {
    when?(page: PublishedDocument): Date | string | undefined
    format?(date: Date): string
  } = {},
) {
  const state = useCurrentDocument()
  const date = createMemo(() => documentUpdated(state().document, props.when))
  return (
    <Show when={date()}>
      <time datetime={date()!.toISOString()}>
        {props.format?.(date()!) ?? date()!.toISOString()}
      </time>
    </Show>
  )
}

function EditLink(props: {
  href(source: string, page: PublishedDocument): string | undefined
  children: JSX.Element
}) {
  const state = useCurrentDocument()
  const href = createMemo(() => documentEditHref(state().document, props.href))
  return (
    <Show when={href()}>
      <a href={href()}>{props.children}</a>
    </Show>
  )
}

function DocumentOutline(props: { view?: OutlineProjection | string; label?: string } = {}) {
  const state = useCurrentDocument()
  const frame = useContext(Frame)
  const prefix = () => frame().prefix
  const entries = createMemo(() => state().selectOutline(props.view))
  function list(nodes: () => OutlineLayout[]): JSX.Element {
    return Outline.List({
      get children() {
        return For({
          get each() {
            return nodes()
          },
          children: (node) =>
            "entry" in node
              ? Outline.Item({
                  children: [
                    Outline.Label({
                      entry: node.entry,
                      get target() {
                        return documentAnchorId(node.entry.anchor, prefix())
                      },
                    }),
                    node.children.length ? list(() => node.children) : undefined,
                  ],
                })
              : Outline.Item({ children: [node.group, list(() => node.children)] }),
        })
      },
    })
  }
  const layout = createMemo(() => outlineLayout(entries()))
  return Show({
    get when() {
      return layout().length > 0
    },
    get children() {
      return Outline.Root({
        get "aria-label"() {
          return props.label ?? "On this page"
        },
        get children() {
          return list(layout)
        },
      })
    },
  })
}

export const Document = {
  Outline: DocumentOutline,
  Root,
  Title,
  Description,
  Content,
  Section: DocumentSection,
  Metadata,
  /** Document presentation items placed in one region, such as related links under the title. */
  Presentation: PresentationRegion,
  PresentationItem,
  Source,
  LastUpdated,
  EditLink,
}
