import { dynamic, type JSX } from "@solidjs/web"
import {
  exampleStatusText,
  type VerifiedExamplesOptions,
} from "@docs-sdk-dev/web/verified-examples"
import type { SolidDocsTheme } from "./theme.js"

export { exampleOutcome, type VerifiedExamplesOptions } from "@docs-sdk-dev/web/verified-examples"

const element = (tag: string, props: Record<string, unknown>) => dynamic(() => tag)(props as never)

/**
 * A badge after each example a verifier checked, naming the checks and the exact software versions they ran with.
 * The default theme shows none; compose this into a project theme with `docs verify-examples` reports in the build:
 * `defineTheme({ extends: verifiedExamplesTheme() })`.
 */
export function verifiedExamplesTheme(options: VerifiedExamplesOptions = {}): SolidDocsTheme {
  return {
    ExampleStatus: (props) => {
      const text = exampleStatusText(props, options)
      if (!text) return null as unknown as JSX.Element
      return element("p", {
        class: "docs-example-status",
        "data-status": text.outcome,
        "data-docs-example-status": props.example,
        children: [
          element("span", { class: "docs-example-badge", children: text.title }),
          text.detail && element("span", { class: "docs-example-detail", children: text.detail }),
        ],
      })
    },
  }
}
