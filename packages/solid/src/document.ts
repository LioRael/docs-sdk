import {
  createComponent,
  createContext,
  createMemo,
  Loading,
  Show,
  useContext,
  type Accessor,
} from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import type { Identity, Provenance } from "@docs-sdk-dev/core"
import { editSource } from "@docs-sdk-dev/core/reader"
import { useDocument, type DocumentState } from "./runtime.js"

type Exact = Extract<DocumentState, { status: "exact" }>
export type PublishedDocument = Exact["document"]
type Section = PublishedDocument["sections"][number]
const Current = createContext<Accessor<Exact>>()

export function useCurrentDocument() {
  return useContext(Current)
}

function Root(props: {
  identity: Identity | string
  children: JSX.Element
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
          return dynamic(() => "article" as const)({
            get children() {
              return props.children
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
    render?(markdown: string, page: PublishedDocument): JSX.Element
  } = {},
) {
  const state = useCurrentDocument()
  const markdown = createMemo(async () => (await state().read(props.section))?.markdown)
  return createComponent(Loading, {
    get fallback() {
      return props.loading
    },
    get children() {
      const text = markdown()
      if (text === undefined) return undefined
      return props.render
        ? props.render(text, state().document)
        : dynamic(() => "pre" as const)({ children: text })
    },
  })
}
function DocumentSection(props: { id: string; children?(section: Section): JSX.Element }) {
  const state = useCurrentDocument()
  const section = () => state().document.sections.find((section) => section.id === props.id)
  return Show({
    get when() {
      return section()
    },
    get children() {
      return dynamic(() => "section" as const)({
        get id() {
          return section()!.id
        },
        get children() {
          return props.children
            ? props.children(section()!)
            : [
                section()!.title &&
                  dynamic(() => "h2" as const)({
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
          children: props.render
            ? props.render(key, value)
            : typeof value === "string"
              ? value
              : JSON.stringify(value),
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
      const sources =
        props.section === undefined
          ? page.provenance
          : (page.sections.find((section) => section.id === props.section)?.provenance ?? [])
      return sources.map((source) => {
        const href = props.href?.(source, page)
        const range = source.range
        const label =
          props.label?.(source) ??
          source.source +
            (range ? ":" + range.start + (range.end !== range.start ? "–" + range.end : "") : "")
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
  const date = createMemo(() => {
    const page = state().document
    const raw = props.when ? props.when(page) : page.meta?.updatedAt
    const value = raw instanceof Date ? raw : typeof raw === "string" ? new Date(raw) : undefined
    return value && Number.isFinite(value.valueOf()) ? value : undefined
  })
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
  const href = createMemo(() => {
    const page = state().document
    const editable = editSource(page)
    return editable ? props.href(editable, page) : undefined
  })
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

export const Document = {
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
