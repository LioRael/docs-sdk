"use client"

import {
  createElement,
  Fragment,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"
import type { Context, Identity } from "@docs-sdk-dev/core"
import { Button } from "@ui-sdk/react/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog"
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
import type { DocumentState } from "@docs-sdk-dev/web/runtime"
import { Document, useCurrentDocument, type DocumentContentProps } from "./document-client.js"
import { DocsLayout, uiSdkTheme, composeThemes, type ReactDocsTheme } from "./theme.js"
import {
  resolveDocsLayout,
  resolveDocumentPresentation,
  type RegionName,
  type ThemeSlot,
} from "@docs-sdk-dev/web/theme"
import { documentSidebar } from "@docs-sdk-dev/web/navigation"
import { DocsRegion } from "./theme.js"
import { EditionNavigation, NavigationTree } from "./navigation.js"
import { SectionSearch } from "./search.js"
import { useDocsRuntime } from "./runtime.js"
import { Reading } from "./reading.js"
import { type ContextSurfaceProps } from "./context.js"

export interface DocsExperienceProps {
  identity: Identity | string
  context?: Context
  fallbackContext?: Context
  section?: string
  anchorPrefix?: string
  siteTitle?: string
  theme?: ReactDocsTheme
  content?: Omit<DocumentContentProps, "section">
  navigation?: boolean
  outline?: boolean
  search?: boolean
  searchScope?: "document" | "context"
  persistence?: ContextSurfaceProps["persistence"]
  urlSync?: boolean
  reading?: {
    progress?: boolean
    preferences?: ComponentProps<typeof Reading.Preference>
  }
  fallback?(state: Exclude<DocumentState, { status: "exact" }>): ReactNode
  onNavigate?(route: string): boolean
  onAnchor?(anchor: string): void
}

function ExperienceLayout({
  surface,
  navigate,
  ...props
}: DocsExperienceProps & { surface: DocumentSurface; navigate(route: string): boolean }) {
  const runtime = useDocsRuntime()
  const { document, locale, navigation, reading, access } = useCurrentDocument()
  const model = documentSurface(surface)
  const labels = labelsFor(locale)
  const presentation = resolveDocumentPresentation(document, navigation)
  const view = documentSidebar(navigation, presentation.sidebar)
  const theme = model.local
    ? props.theme
    : props.theme
      ? composeThemes(uiSdkTheme, props.theme)
      : uiSdkTheme
  const siteTitle = props.siteTitle ?? labels.documentationNavigation
  const region = { document, navigation, locale, labels, siteTitle, visibility: access }
  const renderRegion = (component: ReactDocsTheme[RegionName], children?: ReactNode) =>
    createElement(DocsRegion, { ...region, override: component, children })
  const slot = (name: RegionName, children?: ReactNode) => renderRegion(theme?.[name], children)
  const namedSlot = (name: ThemeSlot) => renderRegion(theme?.slots?.[name])
  const articleHeader = () =>
    slot(
      "ArticleHeader",
      createElement(
        Fragment,
        null,
        createElement(Document.Title, { level: model.local ? 2 : 1 }),
        createElement(Document.Description),
        createElement(Document.Metadata),
      ),
    )
  const content = () =>
    createElement(
      "div",
      { "data-docs-reading-content": "" },
      createElement(Document.Content, {
        format: "auto",
        theme,
        loading: createElement("p", { role: "status" }, labels.documentLoading),
        missing: createElement("p", null, labels.documentSectionUnavailable),
        onError: (_error, retry) =>
          createElement(Button, {
            onClick: retry,
            children: labels.documentRetry,
          }),
        ...props.content,
        section: props.section,
      }),
    )
  const outline = () =>
    (props.outline ?? model.outline) &&
    slot(
      "Outline",
      createElement(
        Fragment,
        null,
        namedSlot("outline.before"),
        presentation.toc && createElement(Document.Outline, { "aria-label": labels.onThisPage }),
        presentation.outlineActions && slot("OutlineActions", namedSlot("outline.actions")),
        namedSlot("outline.after"),
      ),
    )
  const editions = () =>
    (props.navigation ?? model.navigation) &&
    createElement(EditionNavigation, {
      editions: navigation.editions,
      switchers: navigation.switchers,
      text: editionTextFor(labels),
    })
  const search = () =>
    (props.search ?? model.search) &&
    createElement(SectionSearch, {
      label: labels.searchDocumentation,
      placeholder: labels.searchPlaceholder,
      loading: labels.searchLoading,
      failure: labels.searchFailed,
      search: (text, signal) =>
        runtime.search(text, {
          signal,
          context: reading.effective,
          acceptDocument:
            props.searchScope === "document" ? (key) => key === document.key : undefined,
        }),
      navigate: (route) => {
        const href = publicationRoute(runtime, route)
        if (!navigate(href) && !model.local) location.assign(href)
      },
    })
  const Icon = theme?.NavigationIcon
  const icon = Icon ? (name: string) => createElement(Icon, { name }) : undefined
  const sidebar = () =>
    (props.navigation ?? model.navigation) && view
      ? slot(
          "Sidebar",
          createElement(
            Fragment,
            null,
            namedSlot("navigation.before"),
            namedSlot("navigation.filters"),
            createElement(NavigationTree, {
              view,
              documentKey: document.key,
              label: labels.documentationNavigation,
              icon,
            }),
            namedSlot("navigation.after"),
          ),
        )
      : null
  const header = () =>
    slot(
      "Header",
      createElement(
        Fragment,
        null,
        namedSlot("header.start"),
        namedSlot("brand.before"),
        namedSlot("brand.after"),
        namedSlot("header.end"),
      ),
    )
  const pagination = () => slot("Pagination")
  const footer = () => slot("Footer")
  const article = () =>
    createElement(
      Fragment,
      null,
      namedSlot("article.before"),
      articleHeader(),
      namedSlot("article.actions"),
      editions(),
      props.reading?.preferences && createElement(Reading.Preference, props.reading.preferences),
      (props.reading?.progress ?? !model.local) &&
        createElement(Reading.Progress, { label: labels.readingProgress }),
      content(),
      pagination(),
      namedSlot("article.after"),
    )
  const full = !model.local && document.presentation?.layout === "full"
  const layout = resolveDocsLayout(theme, model.layout, full)
    ? createElement(DocsLayout, {
        theme,
        surface: model.layout,
        full,
        document,
        navigation,
        labels,
        locale,
        siteTitle,
        regions: {
          header,
          footer,
          article,
          articleHeader,
          content,
          search,
          outline,
          navigation: sidebar,
          pagination,
        },
      })
    : createElement(Fragment, null, header(), sidebar(), article(), search(), outline(), footer())
  return layout
}

function Experience(props: DocsExperienceProps & { surface: DocumentSurface }) {
  const runtime = useDocsRuntime()
  const model = documentSurface(props.surface)
  const key = documentLocationKey(props.identity)
  const instance = useMemo(
    () => createDocumentInstance({ identity: props.identity }),
    [runtime, key],
  )
  const [, update] = useState(0)
  function navigate(route: string) {
    return navigateDocumentRoute(runtime, route, {
      host: props.onNavigate,
      local: model.local
        ? (next) => {
            instance.navigate(next)
            update((value) => value + 1)
          }
        : undefined,
    })
  }
  const current = instance.current()
  const page = runtime.resolvePage({
    identity: current.identity,
    context: props.context,
    fallback: props.fallbackContext,
  })
  if (page.status !== "exact" && page.status !== "fallback")
    return (
      props.fallback?.(page) ??
      createElement(
        "p",
        { role: "status" },
        labelsFor(props.context?.locale ?? runtime.manifest.dimensionPolicy?.defaultLocale ?? "en")
          .documentUnavailable,
      )
    )
  const labels = labelsFor(page.locale)
  return createElement(
    props.surface === "panel" ? "aside" : "div",
    {
      "data-docs-experience": props.surface,
      className: props.theme || !model.local ? "docs-ui-panel" : undefined,
      "data-docs-theme-scope": "",
      "aria-label": props.surface === "panel" ? page.document.title : undefined,
      onClick: (event) => {
        handleDocumentSurfaceLink(event.nativeEvent, event.currentTarget, navigate)
      },
    },
    model.local &&
      instance.canBack() &&
      createElement(Button, {
        onClick: () => {
          instance.back()
          update((value) => value + 1)
        },
        children: labels.previousPage,
      }),
    createElement(Document.Root, {
      surface: props.surface,
      page,
      persistence: props.persistence,
      urlSync: props.urlSync ?? !model.local,
      activeAnchor: current.anchor,
      anchorPrefix: props.anchorPrefix,
      onAnchor: props.onAnchor,
      children: createElement(ExperienceLayout, { ...props, navigate }),
    }),
  )
}

export function DocsPage(props: DocsExperienceProps) {
  return createElement(Experience, { ...props, surface: "page" })
}

export function DocsEmbed(props: DocsExperienceProps) {
  return createElement(Experience, { ...props, surface: props.section ? "inline" : "embedded" })
}

export function DocsPanel(props: DocsExperienceProps) {
  return createElement(Experience, { ...props, surface: "panel" })
}

export interface DocsDialogProps extends DocsExperienceProps {
  title: string
  trigger: ReactNode
  closeLabel?: string
  open?: ComponentProps<typeof Dialog>["open"]
  onOpenChange?: ComponentProps<typeof Dialog>["onOpenChange"]
}

export function DocsDialog({
  title,
  trigger,
  closeLabel,
  open,
  onOpenChange,
  ...props
}: DocsDialogProps): ReactNode {
  const runtime = useDocsRuntime()
  const labels = labelsFor(
    props.context?.locale ?? runtime.manifest.dimensionPolicy?.defaultLocale ?? "en",
  )
  return createElement(
    Dialog,
    { open, onOpenChange },
    createElement(DialogTrigger, null, trigger),
    createElement(
      DialogContent,
      null,
      createElement(DialogTitle, null, title),
      createElement(DialogClose, null, closeLabel ?? labels.closeDocument),
      createElement(Experience, { ...props, surface: "dialog" }),
    ),
  )
}
