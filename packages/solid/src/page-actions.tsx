import { createEffect, createMemo, createSignal, Show } from "solid-js"
import { labelsFor } from "@docs-sdk-dev/web/labels"
import {
  copyPageMarkdown,
  pageActions,
  pageActionLabels,
  type PageActionsOptions,
} from "@docs-sdk-dev/web/page-actions"
import { copyFeedback } from "@docs-sdk-dev/web/copy"
import { SharePageButton } from "@docs-sdk-dev/solid/internal/share-page"
import { CopyButton } from "./copy.js"
import type { SolidDocsTheme, ThemeRegionProps } from "./theme.js"

export type { PageActionsOptions } from "@docs-sdk-dev/web/page-actions"

export type PageActionsProps = Pick<
  ThemeRegionProps,
  "document" | "locale" | "labels" | "visibility"
> & {
  options?: PageActionsOptions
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

const defaultMarkdown = (route: string) => `/content${route}index.md`

export function PageActions(props: PageActionsProps) {
  const markdown = () => (props.options?.markdown ?? defaultMarkdown)(props.document.route)
  const actions = createMemo(() => {
    if (props.visibility === "protected" || props.document.access || props.document.key === "404")
      return []
    const options = props.options
    const root = options?.url?.replace(/\/+$/, "")
    const path = markdown()
    return pageActions({
      markdown: path,
      pageUrl: root && root + props.document.route,
      absoluteMarkdown: root && path ? root + path : undefined,
      edit: options?.edit?.(props.document.route),
      targets: options?.targets,
      prompt: options?.prompt,
    })
  })
  const labels = createMemo(() => labelsFor(props.locale, props.options?.labels, props.labels))
  const inOutline = () => props.options?.placement === "outline"
  const actionClass = () => (inOutline() ? "outline-action" : "page-action")
  const [ready, setReady] = createSignal(false)
  createEffect(
    () => true,
    (mounted) => {
      setReady(mounted)
    },
  )
  return (
    <Show when={actions().length > 0}>
      <div
        class={inOutline() ? "outline-page-actions" : "page-actions"}
        data-docs-page-actions=""
        data-docs-markdown={markdown()}
      >
        {actions().map((action) => {
          if (action.kind === "share")
            return (
              <Show
                when={ready()}
                fallback={
                  <button
                    type="button"
                    hidden
                    class={actionClass()}
                    data-docs-share-page={action.url}
                    data-copy-link={labels().copyLink}
                    data-close={labels().closeDocument}
                  >
                    {labels().sharePage}
                  </button>
                }
              >
                <SharePageButton
                  url={action.url}
                  className={actionClass()}
                  label={labels().sharePage}
                  copyLink={labels().copyLink}
                  close={labels().closeDocument}
                  copied={labels().copied}
                  failed={labels().copyFailed}
                />
              </Show>
            )
          if (action.kind === "copy") {
            return (
              <CopyButton
                class={actionClass()}
                text={action.markdown}
                copied={labels().copied}
                failed={labels().copyFailed}
                write={copyPageMarkdown}
                render={(button, state) => (
                  <button {...button} hidden={!ready()} data-docs-copy-page="">
                    {copyFeedback(
                      state.status,
                      labels().copyPage,
                      labels().copied,
                      labels().copyFailed,
                    )}
                  </button>
                )}
              />
            )
          }
          const external =
            action.id === "chatgpt" || action.id === "claude" || action.id === "markdown"
          return (
            <a
              class={actionClass()}
              href={action.href}
              target={external ? "_blank" : undefined}
              rel={external ? "noreferrer" : undefined}
            >
              {external && inOutline() && <ExternalArrow />}
              <span>{labels()[pageActionLabels[action.id]]}</span>
              {external && !inOutline() && <ExternalArrow />}
            </a>
          )
        })}
      </div>
    </Show>
  )
}

/**
 * Opt-in page actions for copying published Markdown or opening it in ChatGPT or Claude.
 * Choose `placement: "outline"` to add them to the default Site theme’s desktop outline actions.
 * Pages with access rules omit these actions.
 */
export function pageActionsTheme(options: PageActionsOptions = {}): SolidDocsTheme {
  const region = options.placement === "outline" ? "OutlineActions" : "ArticleHeader"
  return {
    [region]: (props: ThemeRegionProps) => (
      <>
        {props.children}
        <PageActions {...props} options={options} />
      </>
    ),
  }
}
