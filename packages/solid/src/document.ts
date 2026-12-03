import {
  createComponent,
  createContext,
  createMemo,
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
  documentSection,
  documentSources,
  documentUpdated,
  metadataLabel,
  outlineLayout,
  type OutlineLayout,
  sourceLabel,
} from "@docs-sdk-dev/web/document"
import { useDocument, type DocumentState } from "./runtime.js"
import { Outline, ScrollSpy, type OutlineProjection } from "./outline.js"

type Exact = Extract<DocumentState, { status: "exact" }>
export type PublishedDocument = Exact["document"]
type Section = PublishedDocument["sections"][number]
const Current = createContext<Accessor<Exact>>()
const AnchorPrefix = createContext<Accessor<string | undefined>>(() => undefined)

export function useCurrentDocument() {
  return useContext(Current)
}

function Root(props: {
  identity: Identity | string
  children: JSX.Element
  anchorPrefix?: string
  scrollRoot?: HTMLElement
  fallback?(state: Exclude<DocumentState, Exact>): JSX.Element
}) {
  const state = useDocument(() => props.identity)
  const exact = () => {
    const result = state()
    return result.status === "exact" ? result : undefined
  }
  return Show({
    get when() {
      return exact()
    },
    get fallback() {
      const result = state()
      return result.status !== "exact" && props.fallback?.(result)
    },
    keyed: true,
    children: (result: Exact) =>
      createComponent(Current, {
        value: () => result,
        get children() {
          return createComponent(AnchorPrefix, {
            value: () => props.anchorPrefix,
            get children() {
              return dynamic(() => "article" as const)({
                "data-docs-page": "",
                get "data-docs-anchor-prefix"() {
                  return props.anchorPrefix
                },
                get children() {
                  return [
                    props.children,
                    ScrollSpy({
                      get scrollRoot() {
                        return props.scrollRoot
                      },
                    }),
                  ]
                },
              })
            },
          })
        },
      }),
  })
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
  return Show({
    get when() {
      return state().document.description
    },
    get children() {
      return dynamic(() => "p" as const)({
        get children() {
          return state().document.description
        },
      })
    },
  })
}
function Content(
  props: {
    section?: string
    loading?: JSX.Element
    missing?: JSX.Element
    onError?(error: unknown): JSX.Element
    render?(markdown: string, page: PublishedDocument): JSX.Element
  } = {},
) {
  const state = useCurrentDocument()
  const prefix = useContext(AnchorPrefix)
  const read = createMemo(() => {
    const document = state()
    return document.read(props.section).then(
      (result) => ({ document: document.document, markdown: result?.markdown }),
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
        if (props.onError) return props.onError(result.error)
        throw result.error
      }
      if (result.markdown === undefined) return props.missing
      return props.render
        ? props.render(result.markdown, result.document)
        : dynamic(() => "pre" as const)({
            get children() {
              return For({
                each: anchoredMarkdown(result.document, result.markdown!, props.section),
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
  const prefix = useContext(AnchorPrefix)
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
function Metadata(props: { render?(key: string, value: unknown): JSX.Element } = {}) {
  const state = useCurrentDocument()
  return dynamic(() => "dl" as const)({
    get children() {
      return Object.entries(state().document.meta ?? {}).map(([key, value]) => [
        dynamic(() => "dt" as const)({ children: key }),
        dynamic(() => "dd" as const)({
          children: props.render ? props.render(key, value) : metadataLabel(value),
        }),
      ])
    },
  })
}
function Source(
  props: {
    section?: string
    href?(source: Provenance, page: PublishedDocument): string | undefined
    label?(source: Provenance): string
  } = {},
) {
  const state = useCurrentDocument()
  return dynamic(() => "ul" as const)({
    get children() {
      const page = state().document
      return documentSources(page, props.section).map((source) => {
        const href = props.href?.(source, page)
        const label = props.label?.(source) ?? sourceLabel(source)
        return dynamic(() => "li" as const)({
          children: href ? dynamic(() => "a" as const)({ href, children: label }) : label,
        })
      })
    },
  })
}
function LastUpdated(
  props: {
    when?(page: PublishedDocument): Date | string | undefined
    format?(date: Date): string
  } = {},
) {
  const state = useCurrentDocument()
  const date = createMemo(() => documentUpdated(state().document, props.when))
  return Show({
    get when() {
      return date()
    },
    get children() {
      return dynamic(() => "time" as const)({
        get datetime() {
          return date()!.toISOString()
        },
        get children() {
          return props.format?.(date()!) ?? date()!.toISOString()
        },
      })
    },
  })
}
function EditLink(props: {
  href(source: string, page: PublishedDocument): string | undefined
  children: JSX.Element
}) {
  const state = useCurrentDocument()
  const href = createMemo(() => documentEditHref(state().document, props.href))
  return Show({
    get when() {
      return href()
    },
    get children() {
      return dynamic(() => "a" as const)({
        get href() {
          return href()
        },
        get children() {
          return props.children
        },
      })
    },
  })
}

function DocumentOutline(props: { view?: OutlineProjection | string; label?: string } = {}) {
  const state = useCurrentDocument()
  const prefix = useContext(AnchorPrefix)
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
  Source,
  LastUpdated,
  EditLink,
}
