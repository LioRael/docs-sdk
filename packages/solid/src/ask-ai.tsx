import { createMemo } from "solid-js"
import { labelsFor } from "@docs-sdk-dev/web/labels"
import { staticRegion } from "@docs-sdk-dev/web/theme"
import type { SolidDocsTheme } from "./theme.js"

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
  /** The longest question a reader can type. Defaults to 500, as in `createAskHandler`. */
  maxQuestionLength?: number
  /** Replacements for the dialog's text, by locale or language, such as `{ fr: { askAi: "Une question ?" } }`. */
  labels?: Record<string, Partial<Record<AskAiLabel, string>>>
}

/**
 * An Ask AI button in the corner of every page that opens a dialog for questions about the documentation. The default
 * theme has none; compose this into a project theme and serve its endpoint:
 * `defineTheme({ extends: askAiTheme({ endpoint: "/api/ask" }) })`. The button stays hidden until the Site client
 * runs, and the markup is the same on every page of a language, so soft navigation keeps working.
 */
export function askAiTheme(options: AskAiOptions): SolidDocsTheme {
  if (!/^(?:https?:\/\/|\/)\S*$/.test(options.endpoint))
    throw new Error("askAiTheme needs an endpoint path such as /api/ask, or an http(s) URL.")
  const maxLength = options.maxQuestionLength ?? 500
  return {
    Header: staticRegion((props) => {
      const labels = createMemo(() => labelsFor(props.locale, options.labels, props.labels))
      return (
        <>
          {props.children}
          <div class="docs-ask-ai" data-docs-ask-ai={options.endpoint}>
            <button
              type="button"
              class="docs-ask-ai-open"
              data-docs-ask-ai-open=""
              aria-haspopup="dialog"
              hidden
            >
              {labels().askAi}
            </button>
            <dialog class="docs-ask-ai-dialog" aria-labelledby="docs-ask-ai-title">
              <div class="docs-ask-ai-header">
                <h2 id="docs-ask-ai-title">{labels().askAiTitle}</h2>
                <button
                  type="button"
                  class="docs-ask-ai-close"
                  data-docs-ask-ai-close=""
                  aria-label={labels().closeAskAi}
                >
                  ×
                </button>
              </div>
              <form class="docs-ask-ai-form" data-docs-ask-ai-form="">
                <label for="docs-ask-ai-question">{labels().askAiQuestion}</label>
                <textarea
                  id="docs-ask-ai-question"
                  name="question"
                  rows={3}
                  maxlength={maxLength}
                  required
                  placeholder={labels().askAiPlaceholder}
                />
                <button type="submit">{labels().askAiSubmit}</button>
              </form>
              <div
                class="docs-ask-ai-result"
                data-docs-ask-ai-result=""
                aria-live="polite"
                data-loading={labels().askAiLoading}
                data-failed={labels().askAiFailed}
                data-sources={labels().askAiSources}
              />
              <p class="docs-ask-ai-note">{labels().askAiNote}</p>
            </dialog>
          </div>
        </>
      )
    }),
  }
}
