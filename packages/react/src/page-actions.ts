import { createElement, Fragment, type ReactNode } from "react"
import { labelsFor } from "@docs-sdk-dev/web/labels"
import { pageActions, type PageActionTarget } from "@docs-sdk-dev/web/page-actions"
import type { ReactDocsTheme, ThemeRegionProps } from "./theme.js"
import { CopyPageButton } from "./plugin-clients.js"

export interface PageActionsOptions {
  /**
   * The site's absolute URL. Assistant links need it: the assistant fetches the page's Markdown from there. Without it,
   * pages offer Copy page only.
   */
  url?: string
  /**
   * Where a page's published Markdown is served, given its route. Defaults to `/api/markdown/<route>`, the route
   * handler the Next starter has.
   */
  markdown?: (route: string) => string
  /** The actions to offer, in order. Defaults to copy, chatgpt and claude. */
  targets?: readonly PageActionTarget[]
  /** Show actions below the title (default) or in the desktop outline. */
  placement?: "article-header" | "outline"
  /** The text an assistant link starts the conversation with, given the Markdown URL. */
  prompt?: (url: string) => string
  /** Replacements for the action names, by locale or language, such as `{ fr: { copyPage: "Copier" } }`. */
  labels?: Record<string, Partial<Record<"copyPage" | "openInChatGpt" | "openInClaude", string>>>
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

/**
 * Opt-in page actions below the title for copying a page's published Markdown or opening it in ChatGPT or Claude,
 * with the same markup and stylesheet as the Site plugin. Pages with access rules omit them.
 */
export function pageActionsTheme(options: PageActionsOptions = {}): ReactDocsTheme {
  const root = options.url?.replace(/\/+$/, "")
  const inOutline = options.placement === "outline"
  const region = inOutline ? "OutlineActions" : "ArticleHeader"
  const actionClass = inOutline ? "outline-action" : "page-action"
  return {
    [region]: (props: ThemeRegionProps): ReactNode => {
      const { document } = props
      if (props.visibility === "protected" || document.access || document.key === "404")
        return props.children
      const markdown = (options.markdown ?? defaultMarkdown)(document.route)
      const actions = pageActions({
        markdown,
        absoluteMarkdown: root ? root + markdown : undefined,
        targets: options.targets,
        prompt: options.prompt,
      })
      if (!actions.length) return props.children
      const labels = labelsFor(props.locale, options.labels, props.labels)
      return createElement(
        Fragment,
        null,
        props.children,
        createElement(
          "div",
          {
            className: inOutline ? "outline-page-actions" : "page-actions",
            "data-docs-page-actions": "",
            "data-docs-markdown": markdown,
          },
          ...actions.map((action) =>
            action.kind === "copy"
              ? createElement(CopyPageButton, {
                  key: action.id,
                  markdown,
                  label: labels.copyPage,
                  copied: labels.copied,
                  failed: labels.copyFailed,
                  className: actionClass,
                })
              : createElement(
                  "a",
                  {
                    key: action.id,
                    className: actionClass,
                    href: action.href,
                    target: "_blank",
                    rel: "noreferrer",
                  },
                  inOutline && externalArrow(),
                  createElement(
                    "span",
                    null,
                    action.id === "chatgpt" ? labels.openInChatGpt : labels.openInClaude,
                  ),
                  !inOutline && externalArrow(),
                ),
          ),
        ),
      )
    },
  }
}
