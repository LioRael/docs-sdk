import { createMemo, createSignal, For, Show, untrack } from "solid-js"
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
import {
  Document,
  useCurrentDocument,
  type DocumentContentProps,
} from "@docs-sdk-dev/solid/document"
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
  const articleHeader = () => (
    <>
      <Document.Title level={model().local ? 2 : 1} />
      <Document.Description />
      <Document.Metadata />
    </>
  )
  const content = () => (
    <div data-docs-reading-content="">
      <Document.Content
        render={props.content?.render}
        registry={props.content?.registry}
        persistence={props.content?.persistence ?? props.persistence}
        urlSync={props.content?.urlSync ?? props.urlSync ?? !model().local}
        format={props.content?.format ?? "auto"}
        loading={props.content?.loading ?? <p role="status">{labels().documentLoading}</p>}
        missing={props.content?.missing ?? <p>{labels().documentSectionUnavailable}</p>}
        onError={(error, retry) =>
          props.content?.onError ? (
            props.content.onError(error, retry)
          ) : (
            <Button onClick={retry}>{labels().documentRetry}</Button>
          )
        }
        section={props.section}
      />
    </div>
  )
  const outline = () => (
    <Show when={props.outline ?? model().outline}>
      <Document.Outline label={labels().onThisPage} />
    </Show>
  )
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
  const editions = () => (
    <Show
      when={(props.navigation ?? model().navigation) && current().navigation.switchers.length > 0}
    >
      <For each={parts().dimensions}>
        {(dimension) => (
          <nav {...dimension.attrs}>
            {dimension.label}
            <ul>
              {dimension.choices.map((part) => (
                <li>
                  <DimensionSwitcher.Option part={part} />
                </li>
              ))}
            </ul>
          </nav>
        )}
      </For>
    </Show>
  )
  const search = () => (
    <Show when={props.search ?? model().search}>
      <SectionSearch
        label={labels().searchDocumentation}
        placeholder={labels().searchPlaceholder}
        loading={labels().searchLoading}
        failure={labels().searchFailed}
        search={(text, signal) => {
          const { document } = current()
          return runtime().search(text, {
            signal,
            context: document.identity.dimensions,
            acceptDocument:
              props.searchScope === "document" ? (key) => key === document.key : undefined,
          })
        }}
        navigate={(route) => {
          const href = publicationRoute(runtime(), route)
          if (!props.navigate(href) && !model().local) location.assign(href)
        }}
      />
    </Show>
  )
  const navigation = () => (
    <Show when={(props.navigation ?? model().navigation) && view()}>
      <nav aria-label={labels().documentationNavigation}>
        <NavigationTree state={view()!} />
      </nav>
    </Show>
  )
  const reading = () => [
    props.reading?.preferences && <Reading.Preference {...props.reading.preferences} />,
    (props.reading?.progress ?? !model().local) && (
      <Reading.Progress label={labels().readingProgress} />
    ),
  ]
  const article = () => [articleHeader(), editions(), reading(), content()]
  const fallback = () => [navigation(), article(), search(), outline()]
  const theme = () => props.theme ?? (model().local ? undefined : uiSdkTheme)

  return (
    <Show when={theme()} fallback={fallback()}>
      <DocsLayout
        theme={theme()}
        surface={model().layout}
        document={current().document}
        navigation={current().navigation}
        locale={current().locale}
        labels={labels()}
        siteTitle={props.siteTitle ?? labels().documentationNavigation}
        regions={{ article, articleHeader, content, search, outline, navigation }}
      />
    </Show>
  )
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
  const canBack = () => {
    version()
    return model().local && instance().canBack()
  }
  const fallback = () => {
    const state = page()
    if (state.status === "exact" || state.status === "fallback") return
    const locale =
      props.context?.locale ?? runtime().manifest.dimensionPolicy?.defaultLocale ?? "en"
    return props.fallback?.(state) ?? <p role="status">{labelsFor(locale).documentUnavailable}</p>
  }
  return (
    <Show when={exact()} fallback={fallback()}>
      <Root
        data-docs-experience={props.surface}
        class={props.theme || !model().local ? "docs-ui-panel" : undefined}
        aria-label={props.surface === "panel" ? exact()!.document.title : undefined}
        onClick={(event: MouseEvent & { currentTarget: HTMLElement }) =>
          handleDocumentSurfaceLink(event, event.currentTarget, navigate)
        }
      >
        <Show when={canBack()}>
          <Button
            onClick={() => {
              instance().back()
              update((value) => value + 1)
            }}
          >
            {labelsFor(exact()!.locale).previousPage}
          </Button>
        </Show>
        <Document.Root
          surface={props.surface}
          identity={exact()!.document.identity}
          activeAnchor={current().anchor}
          anchorPrefix={props.anchorPrefix}
          onAnchor={(anchor) => props.onAnchor?.(anchor)}
        >
          <ExperienceLayout {...props} navigate={navigate} />
        </Document.Root>
      </Root>
    </Show>
  )
}

export const DocsPage = (props: DocsExperienceProps) => <Experience {...props} surface="page" />
export const DocsEmbed = (props: DocsExperienceProps) => (
  <Experience {...props} surface={props.section ? "inline" : "embedded"} />
)
export const DocsPanel = (props: DocsExperienceProps) => <Experience {...props} surface="panel" />

type DialogProps = Omit<SurfaceDialogProps, "children" | "closeLabel">
export interface DocsDialogProps extends DocsExperienceProps, DialogProps {
  closeLabel?: string
}

export function DocsDialog(props: DocsDialogProps) {
  const runtime = useDocsRuntime()
  const closeLabel = () =>
    props.closeLabel ??
    labelsFor(props.context?.locale ?? runtime().manifest.dimensionPolicy?.defaultLocale ?? "en")
      .closeDocument
  return (
    <SurfaceDialog
      open={props.open}
      onOpenChange={(open, details) => props.onOpenChange?.(open, details)}
      trigger={props.trigger}
      title={props.title}
      closeLabel={closeLabel()}
      fallback={<Button disabled>{props.trigger}</Button>}
    >
      <Experience {...props} surface="dialog" />
    </SurfaceDialog>
  )
}
