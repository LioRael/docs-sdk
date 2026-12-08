import { createComponent, createMemo, createSignal, For, Show, untrack } from "solid-js"
import { clientOnly, dynamic, type JSX } from "@solidjs/web"
import type { Context, Identity } from "@docs-sdk-dev/core"
import { editionParts } from "@docs-sdk-dev/core"
import { doc } from "@docs-sdk-dev/reader"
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
import { createDocumentDimensionControls } from "@docs-sdk-dev/web/dimension"
import { documentSidebar } from "@docs-sdk-dev/web/navigation"
import { editionTextFor, labelsFor } from "@docs-sdk-dev/web/labels"
import type { BrowserPersistenceOptions } from "@docs-sdk-dev/web/persistence"
import type { DocumentState } from "@docs-sdk-dev/web/runtime"
import {
  Document,
  useCurrentDocument,
  type DocumentContentProps,
} from "@docs-sdk-dev/solid/document"
import {
  DocsArticle,
  DocsLayout,
  DocsRegion,
  uiSdkTheme,
  composeThemes,
  type SolidDocsTheme,
} from "./theme.js"
import {
  resolveDocsLayout,
  resolveDocumentPresentation,
  type RegionName,
  type ThemeSlot,
} from "@docs-sdk-dev/web/theme"
import { NavigationTree, createNavigationBehavior } from "./navigation.js"
import { DimensionSwitcher } from "./context.js"
import type { SurfaceDialogProps } from "./experience-dialog.js"
import { useDocsRuntime } from "./runtime.js"
import { Reading } from "./reading.js"

export interface DocsExperienceProps {
  identity: Identity | string
  context?: Context
  fallbackContext?: Context
  /** Host-enforced values stay visible but cannot be changed from this surface. */
  lockedContext?: Context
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
    selectReading(id: string, value: string): void
  },
) {
  const runtime = useDocsRuntime()
  const current = useCurrentDocument()
  const model = () => documentSurface(props.surface)
  const labels = createMemo(() => labelsFor(current().locale))
  const presentation = createMemo(() =>
    resolveDocumentPresentation(current().document, current().navigation),
  )
  const view = createMemo(() => {
    const { document, navigation } = current()
    const value = documentSidebar(navigation, presentation().sidebar)
    return value && createNavigationBehavior(value, document.key)
  })
  const siteTitle = () => props.siteTitle ?? labels().documentationNavigation
  const readingControls = createMemo(() =>
    createDocumentDimensionControls(
      runtime().reader,
      current(),
      editionTextFor(labels()),
      props.selectReading,
    ),
  )
  const dimensionControls = (placement: string, name?: string) =>
    readingControls()(placement, name).map((control) => {
      if (control.kind === "preference")
        return control.available ? <Reading.Preference {...control} /> : null
      return renderEditions(
        editionParts(
          {
            dimensions: [control.switcher],
            editions: [],
          },
          editionTextFor(labels()),
        ),
      )
    })
  const theme = createMemo(() => {
    if (model().local) return props.theme
    return props.theme ? composeThemes(uiSdkTheme, props.theme) : uiSdkTheme
  })
  const full = () => !model().local && current().document.presentation?.layout === "full"
  const hasLayout = () => !!resolveDocsLayout(theme(), model().layout, full())
  const Region = (
    props: ({ name: RegionName; slot?: never } | { slot: ThemeSlot; name?: never }) & {
      children?: JSX.Element
    },
  ) => (
    <DocsRegion
      theme={theme()}
      select={props.slot === undefined ? { name: props.name } : { slot: props.slot }}
      document={current().document}
      visibility={current().access}
      navigation={current().navigation}
      locale={current().locale}
      labels={labels()}
      siteTitle={siteTitle()}
      dimensionControls={dimensionControls}
    >
      {props.children}
    </DocsRegion>
  )
  const articleHeader = () => (
    <Region name="ArticleHeader">
      <Document.Title level={model().local ? 2 : 1} />
      <Document.Description />
      <Document.Metadata />
    </Region>
  )
  const content = () => (
    <div data-docs-reading-content="">
      <Document.Content
        render={props.content?.render}
        theme={props.content?.theme ?? theme()}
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
      <Region name="Outline">
        <Region slot="outline.before" />
        <Show when={presentation().toc}>
          <Document.Outline label={labels().onThisPage} />
        </Show>
        <Show when={presentation().outlineActions}>
          <Region name="OutlineActions">
            <Region slot="outline.actions" />
          </Region>
        </Show>
        <Region slot="outline.after" />
      </Region>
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
  const renderEditions = (value: ReturnType<typeof editionParts>) => (
    <For each={value.dimensions}>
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
  )
  const editions = () => (
    <Show
      when={(props.navigation ?? model().navigation) && current().navigation.switchers.length > 0}
    >
      {renderEditions(parts())}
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
            context: current().reading.effective,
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
  const navigationIcon = (name: string) => {
    const Icon = theme()?.NavigationIcon
    return Icon ? createComponent(Icon, { name }) : null
  }
  const navigation = () => (
    <Show when={(props.navigation ?? model().navigation) && view()}>
      <Region name="Sidebar">
        <Region slot="navigation.before" />
        <Region slot="navigation.filters" />
        <nav aria-label={labels().documentationNavigation}>
          <NavigationTree
            state={view()!}
            icon={theme()?.NavigationIcon ? navigationIcon : undefined}
          />
        </nav>
        <Region slot="navigation.after" />
      </Region>
    </Show>
  )
  const reading = () => [
    props.reading?.preferences && <Reading.Preference {...props.reading.preferences} />,
    (props.reading?.progress ?? !model().local) && (
      <Reading.Progress label={labels().readingProgress} />
    ),
  ]
  const header = () => (
    <Region name="Header">
      <Region slot="header.start" />
      <Region slot="brand.before" />
      <Region slot="brand.after" />
      <Region slot="header.end" />
    </Region>
  )
  const pagination = () => <Region name="Pagination" />
  const footer = () => <Region name="Footer" />
  const article = () => (
    <DocsArticle
      theme={theme()}
      document={current().document}
      visibility={current().access}
      navigation={current().navigation}
      locale={current().locale}
      labels={labels()}
      siteTitle={siteTitle()}
      dimensionControls={dimensionControls}
      regions={{ articleHeader, reading: () => [editions(), reading()], content, pagination }}
    />
  )
  const fallback = () => [header(), navigation(), article(), search(), outline(), footer()]

  return (
    <Show when={hasLayout()} fallback={fallback()}>
      <DocsLayout
        theme={theme()}
        surface={model().layout}
        full={full()}
        document={current().document}
        navigation={current().navigation}
        locale={current().locale}
        labels={labels()}
        siteTitle={siteTitle()}
        dimensionControls={dimensionControls}
        regions={{
          header,
          article,
          articleHeader,
          content,
          search,
          outline,
          navigation,
          footer,
          pagination,
        }}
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
  function selectReading(id: string, value: string) {
    instance().selectReading(id, value)
    update((value) => value + 1)
  }
  const page = createMemo(() => {
    const location = current().identity
    const identity = typeof location === "string" ? doc(location) : location
    return runtime().resolvePage({
      identity,
      context: {
        ...props.context,
        ...instance().reading(() => runtime().reader.context(identity).definitions),
      },
      locked: props.lockedContext,
      fallback: props.fallbackContext,
    })
  })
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
        data-docs-theme-scope=""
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
          page={exact()!}
          activeAnchor={current().anchor}
          anchorPrefix={props.anchorPrefix}
          onAnchor={(anchor) => props.onAnchor?.(anchor)}
        >
          <ExperienceLayout {...props} navigate={navigate} selectReading={selectReading} />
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
