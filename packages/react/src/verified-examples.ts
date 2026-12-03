import { createElement, type ReactNode } from "react"
import {
  exampleStatusText,
  type VerifiedExamplesOptions,
} from "@docs-sdk-dev/web/verified-examples"
import type { ReactDocsTheme } from "./theme.js"

export { exampleOutcome, type VerifiedExamplesOptions } from "@docs-sdk-dev/web/verified-examples"

/**
 * A badge after each example a verifier checked, naming the checks and the exact software versions they ran with,
 * with the same markup and stylesheet as the Site plugin. The publication carries the recorded checks, so build it
 * with `docs verify-examples` reports in the project: `defineTheme({ extends: verifiedExamplesTheme() })`.
 */
export function verifiedExamplesTheme(options: VerifiedExamplesOptions = {}): ReactDocsTheme {
  return {
    ExampleStatus: (props): ReactNode => {
      const text = exampleStatusText(props, options)
      if (!text) return null
      return createElement(
        "p",
        {
          className: "docs-example-status",
          "data-status": text.outcome,
          "data-docs-example-status": props.example,
        },
        createElement("span", { className: "docs-example-badge" }, text.title),
        text.detail && createElement("span", { className: "docs-example-detail" }, text.detail),
      )
    },
  }
}
