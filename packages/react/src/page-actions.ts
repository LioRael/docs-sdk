import { createElement, Fragment, type ReactNode } from "react"
import { labelsFor } from "@docs-sdk-dev/web/labels"
import {
  pageActions,
  pageActionLabels,
  type PageActionsOptions,
} from "@docs-sdk-dev/web/page-actions"
import type { ReactDocsTheme, ThemeRegionProps } from "./theme.js"
import { SharePageButton } from "./share-page.js"
import { CopyPageButton } from "./plugin-clients.js"

export type { PageActionsOptions } from "@docs-sdk-dev/web/page-actions"

export type PageActionsProps = Pick<
  ThemeRegionProps,
  "document" | "locale" | "labels" | "visibility"
> & {
  options?: PageActionsOptions
}

const defaultMarkdown = (route: string) => "/api/markdown" + route.replace(/\/$/, "")

const externalArrow = () =>
  createElement(
    "svg",
    {
      width: 16,
      height: 16,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 2,
      "aria-hidden": true,
    },
    createElement("path", { d: "M7 17 17 7M7 7h10v10" }),
  )

export function PageActions({
  document,
  locale,
  labels: themeLabels,
  visibility,
  options = {},
}: PageActionsProps): ReactNode {
  if (visibility === "protected" || document.access || document.key === "404") return null
  const root = options.url?.replace(/\/+$/, "")
  const markdown = (options.markdown ?? defaultMarkdown)(document.route)
  const actions = pageActions({
    markdown,
    pageUrl: root && root + document.route,
    absoluteMarkdown: root && markdown ? root + markdown : undefined,
    edit: options.edit?.(document.route),
    targets: options.targets,
    prompt: options.prompt,
  })
  if (!actions.length) return null
  const labels = labelsFor(locale, options.labels, themeLabels)
  const inOutline = options.placement === "outline"
  const actionClass = inOutline ? "outline-action" : "page-action"
  return createElement(
    "div",
    {
      className: inOutline ? "outline-page-actions" : "page-actions",
      "data-docs-page-actions": "",
      "data-docs-markdown": markdown,
    },
    ...actions.map((action) => {
      if (action.kind === "share")
        return createElement(SharePageButton, {
          key: action.id,
          url: action.url,
          className: actionClass,
          label: labels.sharePage,
          copyLink: labels.copyLink,
          close: labels.closeDocument,
          copied: labels.copied,
          failed: labels.copyFailed,
        })
      if (action.kind === "copy")
        return createElement(CopyPageButton, {
          key: action.id,
          markdown: action.markdown,
          label: labels.copyPage,
          copied: labels.copied,
          failed: labels.copyFailed,
          className: actionClass,
        })
      const external = action.id === "chatgpt" || action.id === "claude" || action.id === "markdown"
      return createElement(
        "a",
        {
          key: action.id,
          className: actionClass,
          href: action.href,
          ...(external && { target: "_blank", rel: "noreferrer" }),
        },
        external && inOutline && externalArrow(),
        createElement("span", null, labels[pageActionLabels[action.id]]),
        external && !inOutline && externalArrow(),
      )
    }),
  )
}

/**
 * Opt-in page actions below the title for copying a page's published Markdown or opening it in ChatGPT or Claude,
 * with the same markup and stylesheet as the Site plugin. Pages with access rules omit them.
 */
export function pageActionsTheme(options: PageActionsOptions = {}): ReactDocsTheme {
  const region = options.placement === "outline" ? "OutlineActions" : "ArticleHeader"
  return {
    [region]: (props: ThemeRegionProps): ReactNode =>
      createElement(
        Fragment,
        null,
        props.children,
        createElement(PageActions, { ...props, options }),
      ),
  }
}
