import { createMemo } from "solid-js"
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

function ExternalArrow() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      aria-hidden="true"
    >
      <path d="M7 17 17 7M7 7h10v10" />
    </svg>
  )
}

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
      const markdown = () => `/content${props.document.route}index.md`
      const actions = createMemo(() =>
        props.visibility === "protected" || props.document.access || props.document.key === "404"
          ? []
          : pageActions({
              markdown: markdown(),
              absoluteMarkdown: root ? root + markdown() : undefined,
              targets: options.targets,
              prompt: options.prompt,
            }),
      )
      const labels = createMemo(() => labelsFor(props.locale, options.labels, props.labels))
      const actionClass = inOutline ? "outline-action" : "page-action"
      // Copy needs a script, so its button stays hidden until the Site client enhances it; links work without one.
      return (
        <>
          {props.children}
          {actions().length > 0 && (
            <div
              class={inOutline ? "outline-page-actions" : "page-actions"}
              data-docs-page-actions=""
              data-docs-markdown={markdown()}
            >
              {actions().map((action) =>
                action.kind === "copy" ? (
                  <button type="button" class={actionClass} data-docs-copy-page="" hidden>
                    {labels().copyPage}
                  </button>
                ) : (
                  <a class={actionClass} href={action.href} target="_blank" rel="noreferrer">
                    {inOutline && <ExternalArrow />}
                    <span>
                      {action.id === "chatgpt" ? labels().openInChatGpt : labels().openInClaude}
                    </span>
                    {!inOutline && <ExternalArrow />}
                  </a>
                ),
              )}
            </div>
          )}
        </>
      )
    },
  }
}
