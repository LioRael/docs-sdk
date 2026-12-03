import { createElement, Fragment, type ReactNode } from "react"
import { labelsFor, type Labels } from "@docs-sdk-dev/web/labels"
import type { ReactDocsTheme, ThemeRegionProps } from "./theme.js"
import { AskAiClient } from "./plugin-clients.js"

type AskAiLabel =
  | "askAi"
  | "askAiTitle"
  | "askAiQuestion"
  | "askAiPlaceholder"
  | "askAiSubmit"
  | "askAiLoading"
  | "askAiFailed"
  | "askAiSources"
  | "askAiNote"
  | "closeAskAi"

export interface AskAiOptions {
  /**
   * Where questions are sent: a path on the same site, such as `/api/ask`, or an absolute URL. The endpoint answers
   * `POST { question, context }` with `{ answer, sources }`; `createAskHandler` from `@docs-sdk-dev/reader/ask` is one.
   */
  endpoint: string
  /** The site's base path, prefixed to source links, as in Next's `basePath`. Defaults to none. */
  base?: string
  /** The longest question a reader can type. Defaults to 500, as in `createAskHandler`. */
  maxQuestionLength?: number
  /** Replacements for the dialog's text, by locale or language, such as `{ fr: { askAi: "Une question ?" } }`. */
  labels?: Record<string, Partial<Record<AskAiLabel, string>>>
}

/**
 * An Ask AI button in the corner of every page that opens a dialog for questions about the documentation, with the
 * same markup and stylesheet as the Site plugin: `defineTheme({ extends: askAiTheme({ endpoint: "/api/ask" }) })`.
 * Each question carries the page's edition, such as its language. The button stays hidden until scripts run.
 */
export function askAiTheme(options: AskAiOptions): ReactDocsTheme {
  if (!/^(?:https?:\/\/|\/)\S*$/.test(options.endpoint))
    throw new Error("askAiTheme needs an endpoint path such as /api/ask, or an http(s) URL.")
  const maxLength = options.maxQuestionLength ?? 500
  return {
    Header: (props: ThemeRegionProps): ReactNode => {
      const labels: Labels = labelsFor(
        props.locale,
        options.labels as Record<string, Record<string, string>> | undefined,
      )
      const ask = createElement(
        "div",
        { className: "docs-ask-ai", "data-docs-ask-ai": options.endpoint },
        createElement(
          "button",
          {
            type: "button",
            className: "docs-ask-ai-open",
            "data-docs-ask-ai-open": "",
            "aria-haspopup": "dialog",
            hidden: true,
            suppressHydrationWarning: true,
          },
          labels.askAi,
        ),
        createElement(
          "dialog",
          { className: "docs-ask-ai-dialog", "aria-labelledby": "docs-ask-ai-title" },
          createElement(
            "div",
            { className: "docs-ask-ai-header" },
            createElement("h2", { id: "docs-ask-ai-title" }, labels.askAiTitle),
            createElement(
              "button",
              {
                type: "button",
                className: "docs-ask-ai-close",
                "data-docs-ask-ai-close": "",
                "aria-label": labels.closeAskAi,
              },
              "×",
            ),
          ),
          createElement(
            "form",
            { className: "docs-ask-ai-form", "data-docs-ask-ai-form": "" },
            createElement("label", { htmlFor: "docs-ask-ai-question" }, labels.askAiQuestion),
            createElement("textarea", {
              id: "docs-ask-ai-question",
              name: "question",
              rows: 3,
              maxLength,
              required: true,
              placeholder: labels.askAiPlaceholder,
            }),
            createElement("button", { type: "submit" }, labels.askAiSubmit),
          ),
          createElement("div", {
            className: "docs-ask-ai-result",
            "data-docs-ask-ai-result": "",
            "aria-live": "polite",
            "data-loading": labels.askAiLoading,
            "data-failed": labels.askAiFailed,
            "data-sources": labels.askAiSources,
            suppressHydrationWarning: true,
          }),
          createElement("p", { className: "docs-ask-ai-note" }, labels.askAiNote),
        ),
        createElement(AskAiClient, {
          context: { ...props.document.identity.dimensions },
          base: options.base,
        }),
      )
      return createElement(Fragment, null, props.children, ask)
    },
  }
}
