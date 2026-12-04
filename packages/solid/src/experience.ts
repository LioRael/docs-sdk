import { createComponent, createMemo, createSignal, For, merge, Show, untrack } from "solid-js"
import { clientOnly, dynamic, type JSX } from "@solidjs/web"
import type { Context, Identity } from "@docs-sdk-dev/core"
import { editionParts } from "@docs-sdk-dev/core"
import { Button } from "@ui-sdk/solid/button"
import {
  createDocumentInstance,
  documentLocationKey,
  documentSurface,
  handleDocumentSurfaceLink,
  navigateDocumentRoute,
  publicationRoute,
  type DocumentSurface,
} from "@docs-sdk-dev/web/document"
import { editionTextFor, labelsFor } from "@docs-sdk-dev/web/labels"
import type { BrowserPersistenceOptions } from "@docs-sdk-dev/web/persistence"
import type { DocumentState } from "@docs-sdk-dev/web/runtime"
import { Document, useCurrentDocument, type DocumentContentProps } from "./document.js"
import { DocsLayout, uiSdkTheme, type SolidDocsTheme } from "./theme.js"
import { NavigationTree, createNavigationBehavior } from "./navigation.js"
import { DimensionSwitcher } from "./context.js"
import type { SurfaceDialogProps } from "./experience-dialog.js"
import { useDocsRuntime } from "./runtime.js"
import { Reading } from "./reading.js"

export interface DocsExperienceProps {
  identity: Identity | string
  context?: Context
  fallbackContext?: Context
  section?: string
  anchorPrefix?: string
  siteTitle?: string
  theme?: SolidDocsTheme
  content?: Omit<DocumentContentProps, "section">
  navigation?: boolean
  outline?: boolean
  search?: boolean
  searchScope?: "document" | "context"
  persistence?: BrowserPersistenceOptions
  urlSync?: boolean
  reading?: {
    progress?: boolean
    preferences?: Parameters<typeof Reading.Preference>[0]
  }
  fallback?(state: Exclude<DocumentState, { status: "exact" }>): JSX.Element
  onNavigate?(route: string): boolean
  onAnchor?(anchor: string): void
}

const SectionSearch = clientOnly(() => import("./search-ui.js"), {
  export: "SectionSearch",
  lazy: true,
})
const SurfaceDialog = clientOnly(() => import("./experience-dialog.js"), { lazy: true })

const Paragraph = dynamic(() => "p" as const)
const Nav = dynamic(() => "nav" as const)
const List = dynamic(() => "ul" as const)
const Item = dynamic(() => "li" as const)

function ExperienceLayout(
  props: DocsExperienceProps & {
    surface: DocumentSurface
    navigate(route: string): boolean
  },
) {
  const runtime = useDocsRuntime()
  const current = useCurrentDocument()
  const model = () => documentSurface(props.surface)
  const labels = createMemo(() => labelsFor(current().locale))
  const view = createMemo(() => {
    const { document } = current()
    const value = runtime().reader.navigation(document.identity)?.view
    return value && createNavigationBehavior(value, document.key)
  })
  const articleHeader = () => [
    Document.Title({
      get level() {
        return model().local ? 2 : 1
      },
    }),
    Document.Description(),
    Document.Metadata(),
  ]
  const content = () =>
    dynamic(() => "div" as const)({
      "data-docs-reading-content": "",
      get children() {
        return Document.Content({
          get render() {
            return props.content?.render
          },
          get registry() {
            return props.content?.registry
          },
          get persistence() {
            return props.content?.persistence ?? props.persistence
          },
          get urlSync() {
            return props.content?.urlSync ?? props.urlSync ?? !model().local
          },
          get format() {
            return props.content?.format ?? "auto"
          },
          get loading() {
            return (
              props.content?.loading ??
              Paragraph({
                role: "status",
                children: labels().documentLoading,
              })
            )
          },
          get missing() {
            return (
              props.content?.missing ??
              Paragraph({
                children: labels().documentSectionUnavailable,
              })
            )
          },
          onError(error, retry) {
            if (props.content?.onError) return props.content.onError(error, retry)
            return createComponent(Button, {
              onClick: retry,
              children: labels().documentRetry,
            })
          },
          get section() {
            return props.section
          },
        })
      },
    })
  const outline = () =>
    Show({
      get when() {
        return props.outline ?? model().outline
      },
      get children() {
        return Document.Outline({
          get label() {
            return labels().onThisPage
          },
        })
      },
    })
  const editions = () =>
    Show({
      get when() {
        return (props.navigation ?? model().navigation) && current().navigation.switchers.length > 0
      },
      get children() {
        const parts = () => {
          const { editions, switchers } = current().navigation
          return editionParts(
            {
              dimensions: switchers,
              editions: editions.map((edition) => ({
                document: { route: edition.route, title: edition.title },
                dimensions: edition.dimensions,
                current: edition.current,
              })),
            },
            editionTextFor(labels()),
          )
        }
        return For({
          get each() {
            return parts().dimensions
          },
          children(dimension) {
            return Nav({
              ...dimension.attrs,
              children: [
                dimension.label,
                List({
                  get children() {
                    return dimension.choices.map((part) =>
                      Item({ children: DimensionSwitcher.Option({ part }) }),
                    )
                  },
                }),
              ],
            })
          },
        })
      },
    })
  const search = () =>
    Show({
      get when() {
        return props.search ?? model().search
      },
      get children() {
        return createComponent(SectionSearch, {
          get label() {
            return labels().searchDocumentation
          },
          get placeholder() {
            return labels().searchPlaceholder
          },
          get loading() {
            return labels().searchLoading
          },
          get failure() {
            return labels().searchFailed
          },
          search(text, signal) {
            const { document } = current()
            return runtime().search(text, {
              signal,
              context: document.identity.dimensions,
              acceptDocument:
                props.searchScope === "document" ? (key) => key === document.key : undefined,
            })
          },
          navigate(route) {
            const href = publicationRoute(runtime(), route)
            if (!props.navigate(href) && !model().local) location.assign(href)
          },
        })
      },
    })
  const navigation = () =>
    Show({
      get when() {
        return (props.navigation ?? model().navigation) && view()
      },
      get children() {
        return Nav({
          get "aria-label"() {
            return labels().documentationNavigation
          },
          get children() {
            return NavigationTree({
              get state() {
                return view()!
              },
            })
          },
        })
      },
    })
  const reading = () => [
    props.reading?.preferences && Reading.Preference(props.reading.preferences),
    (props.reading?.progress ?? !model().local) &&
      Reading.Progress({ label: labels().readingProgress }),
  ]
  const article = () => [articleHeader(), editions(), reading(), content()]
  const fallback = () => [navigation(), article(), search(), outline()]
  const theme = () => props.theme ?? (model().local ? undefined : uiSdkTheme)

  return Show({
    get when() {
      return theme()
    },
    get fallback() {
      return fallback()
    },
    get children() {
      return createComponent(DocsLayout, {
        get theme() {
          return theme()
        },
        get surface() {
          return model().layout
        },
        get document() {
          return current().document
        },
        get navigation() {
          return current().navigation
        },
        get locale() {
          return current().locale
        },
        get labels() {
          return labels()
        },
        get siteTitle() {
          return props.siteTitle ?? labels().documentationNavigation
        },
        regions: { article, articleHeader, content, search, outline, navigation },
      })
    },
  })
}

function Experience(props: DocsExperienceProps & { surface: DocumentSurface }) {
  const runtime = useDocsRuntime()
  const model = () => documentSurface(props.surface)
  const key = createMemo(() => documentLocationKey(props.identity))
  const instance = createMemo(() => {
    key()
    runtime()
    return createDocumentInstance({ identity: untrack(() => props.identity) })
  })
  const [version, update] = createSignal(0)
  const current = () => {
    version()
    return instance().current()
  }
  function navigate(route: string) {
    return navigateDocumentRoute(runtime(), route, {
      host: props.onNavigate,
      local: model().local
        ? (next) => {
            instance().navigate(next)
            update((value) => value + 1)
          }
        : undefined,
    })
  }
  const page = createMemo(() =>
    runtime().resolvePage({
      identity: current().identity,
      context: props.context,
      fallback: props.fallbackContext,
    }),
  )
  const exact = () => {
    const result = page()
    return result.status === "exact" || result.status === "fallback" ? result : undefined
  }
  const Root = dynamic(() => (props.surface === "panel" ? ("aside" as const) : ("div" as const)))
  return Show({
    get when() {
      return exact()
    },
    get fallback() {
      const state = page()
      if (state.status === "exact" || state.status === "fallback") return
      return (
        props.fallback?.(state) ??
        Paragraph({
          role: "status",
          children: labelsFor(
            props.context?.locale ?? runtime().manifest.dimensionPolicy?.defaultLocale ?? "en",
          ).documentUnavailable,
        })
      )
    },
    get children() {
      return Root({
        get "data-docs-experience"() {
          return props.surface
        },
        get class() {
          return props.theme || !model().local ? "docs-ui-panel" : undefined
        },
        get "aria-label"() {
          return props.surface === "panel" ? exact()!.document.title : undefined
        },
        onClick: (event: MouseEvent & { currentTarget: HTMLElement }) =>
          handleDocumentSurfaceLink(event, event.currentTarget, navigate),
        get children() {
          return [
            Show({
              get when() {
                version()
                return model().local && instance().canBack()
              },
              get children() {
                return createComponent(Button, {
                  onClick() {
                    instance().back()
                    update((value) => value + 1)
                  },
                  get children() {
                    return labelsFor(exact()!.locale).previousPage
                  },
                })
              },
            }),
            Document.Root({
              get surface() {
                return props.surface
              },
              get identity() {
                return exact()!.document.identity
              },
              get activeAnchor() {
                return current().anchor
              },
              get anchorPrefix() {
                return props.anchorPrefix
              },
              onAnchor: (anchor) => props.onAnchor?.(anchor),
              get children() {
                return createComponent(ExperienceLayout, merge(props, { navigate }))
              },
            }),
          ]
        },
      })
    },
  })
}

function experience(props: DocsExperienceProps, surface: () => DocumentSurface) {
  return createComponent(
    Experience,
    merge(props, {
      get surface() {
        return surface()
      },
    }),
  )
}

export const DocsPage = (props: DocsExperienceProps) => experience(props, () => "page")
export const DocsEmbed = (props: DocsExperienceProps) =>
  experience(props, () => (props.section ? "inline" : "embedded"))
export const DocsPanel = (props: DocsExperienceProps) => experience(props, () => "panel")
type DialogProps = Omit<SurfaceDialogProps, "children" | "closeLabel">
export interface DocsDialogProps extends DocsExperienceProps, DialogProps {
  closeLabel?: string
}

export function DocsDialog(props: DocsDialogProps) {
  const runtime = useDocsRuntime()
  return createComponent(SurfaceDialog, {
    get open() {
      return props.open
    },
    onOpenChange: (open, details) => props.onOpenChange?.(open, details),
    get trigger() {
      return props.trigger
    },
    get title() {
      return props.title
    },
    get closeLabel() {
      return (
        props.closeLabel ??
        labelsFor(
          props.context?.locale ?? runtime().manifest.dimensionPolicy?.defaultLocale ?? "en",
        ).closeDocument
      )
    },
    get children() {
      return experience(props, () => "dialog")
    },
    get fallback() {
      return createComponent(Button, {
        disabled: true,
        get children() {
          return props.trigger
        },
      })
    },
  })
}
