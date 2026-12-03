import { dynamic, type JSX } from "@solidjs/web"
import { labelsFor } from "@docs-sdk-dev/web/labels"
import { pageActions, type PageActionTarget } from "@docs-sdk-dev/web/page-actions"
import type { SolidDocsTheme } from "./theme.js"

export interface PageActionsOptions {
  /**
   * The site's absolute URL, as in `site.url`. Assistant links need it: the assistant fetches the page's Markdown from
   * there. Without it, pages offer Copy page only.
   */
  url?: string
  /** The actions to offer, in order. Defaults to copy, chatgpt and claude. */
  targets?: readonly PageActionTarget[]
  /** The text an assistant link starts the conversation with, given the Markdown URL. */
  prompt?: (url: string) => string
  /** Replacements for the action names, by locale or language, such as `{ fr: { copyPage: "Copier" } }`. */
  labels?: Record<string, Partial<Record<"copyPage" | "openInChatGpt" | "openInClaude", string>>>
}

const element = (tag: string, props: Record<string, unknown>) => dynamic(() => tag)(props as never)

/**
 * Page actions under each page's title: Copy page copies its published Markdown, and Open in ChatGPT or Claude asks
 * that assistant to read it. The default theme offers none; compose this into a project theme to offer them:
 * `defineTheme({ extends: pageActionsTheme({ url: "https://docs.example.org" }) })`. A page with access rules offers
 * no actions, so its address never reaches an assistant.
 */
export function pageActionsTheme(options: PageActionsOptions = {}): SolidDocsTheme {
  const root = options.url?.replace(/\/+$/, "")
  return {
    ArticleHeader: (props) => {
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
      // Copy needs a script, so its button stays hidden until the Site client enhances it; links work without one.
      const bar = element("div", {
        class: "page-actions",
        "data-docs-page-actions": "",
        "data-docs-markdown": markdown,
        children: actions.map((action) =>
          action.kind === "copy"
            ? element("button", {
                type: "button",
                class: "page-action",
                "data-docs-copy-page": "",
                hidden: true,
                children: labels.copyPage,
              })
            : element("a", {
                class: "page-action",
                href: action.href,
                target: "_blank",
                rel: "noreferrer",
                children: [
                  action.id === "chatgpt" ? labels.openInChatGpt : labels.openInClaude,
                  element("span", { "aria-hidden": "true", children: " ↗" }),
                ],
              }),
        ),
      })
      return [props.children, bar] as unknown as JSX.Element
    },
  }
}
