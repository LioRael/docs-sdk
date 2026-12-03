import { dynamic, type JSX } from "@solidjs/web"
import { labelsFor } from "@docs-sdk-dev/web/labels"
import { pageActions, type PageActionTarget } from "@docs-sdk-dev/web/page-actions"
import type { SolidDocsTheme, ThemeRegionProps } from "./theme.js"

export interface PageActionsOptions {
  /**
   * The site's absolute URL, as in `site.url`. Assistant links need it: the assistant fetches the page's Markdown from
   * there. Without it, pages offer Copy page only.
   */
  url?: string
  /** The actions to offer, in order. Defaults to copy, chatgpt and claude. */
  targets?: readonly PageActionTarget[]
  /** Show actions below the title (default) or in the default Site theme’s desktop outline actions. */
  placement?: "article-header" | "outline"
  /** The text an assistant link starts the conversation with, given the Markdown URL. */
  prompt?: (url: string) => string
  /** Replacements for the action names, by locale or language, such as `{ fr: { copyPage: "Copier" } }`. */
  labels?: Record<string, Partial<Record<"copyPage" | "openInChatGpt" | "openInClaude", string>>>
}

const element = (tag: string, props: Record<string, unknown>) => dynamic(() => tag)(props as never)

const externalArrow = () =>
  element("svg", {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": 2,
    "aria-hidden": "true",
    children: element("path", { d: "M7 17 17 7M7 7h10v10" }),
  })

/**
 * Opt-in page actions for copying published Markdown or opening it in ChatGPT or Claude.
 * Choose `placement: "outline"` to add them to the default Site theme’s desktop outline actions.
 * Pages with access rules omit these actions.
 */
export function pageActionsTheme(options: PageActionsOptions = {}): SolidDocsTheme {
  const root = options.url?.replace(/\/+$/, "")
  const inOutline = options.placement === "outline"
  const region = inOutline ? "OutlineActions" : "ArticleHeader"
  return {
    [region]: (props: ThemeRegionProps) => {
      const { document } = props
      if (document.access || document.key === "404") return props.children
      const markdown = `/content${document.route}index.md`
      const actions = pageActions({
        markdown,
        absoluteMarkdown: root ? root + markdown : undefined,
        targets: options.targets,
        prompt: options.prompt,
      })
      if (!actions.length) return props.children
      const labels = labelsFor(
        props.locale,
        options.labels as Record<string, Record<string, string>> | undefined,
      )
      const actionClass = inOutline ? "outline-action" : "page-action"
      // Copy needs a script, so its button stays hidden until the Site client enhances it; links work without one.
      const group = element("div", {
        class: inOutline ? "outline-page-actions" : "page-actions",
        "data-docs-page-actions": "",
        "data-docs-markdown": markdown,
        children: actions.map((action) => {
          if (action.kind === "copy") {
            return element("button", {
              type: "button",
              class: actionClass,
              "data-docs-copy-page": "",
              hidden: true,
              children: labels.copyPage,
            })
          }
          const label = element("span", {
            children: action.id === "chatgpt" ? labels.openInChatGpt : labels.openInClaude,
          })
          const arrow = externalArrow()
          return element("a", {
            class: actionClass,
            href: action.href,
            target: "_blank",
            rel: "noreferrer",
            children: inOutline ? [arrow, label] : [label, arrow],
          })
        }),
      })
      return [props.children, group] as unknown as JSX.Element
    },
  }
}
