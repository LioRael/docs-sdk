import {
  exampleStatusText,
  type VerifiedExamplesOptions,
} from "@docs-sdk-dev/web/verified-examples"
import type { SolidDocsTheme } from "./theme.js"

export { exampleOutcome, type VerifiedExamplesOptions } from "@docs-sdk-dev/web/verified-examples"

/**
 * A badge after each example a verifier checked, naming the checks and the exact software versions they ran with.
 * The default theme shows none; compose this into a project theme with `docs verify-examples` reports in the build:
 * `defineTheme({ extends: verifiedExamplesTheme() })`.
 */
export function verifiedExamplesTheme(options: VerifiedExamplesOptions = {}): SolidDocsTheme {
  return {
    ExampleStatus: (props) => {
      const text = exampleStatusText(props, options)
      return (
        <>
          {text && (
            <p
              class="docs-example-status"
              data-status={text.outcome}
              data-docs-example-status={props.example}
            >
              <span class="docs-example-badge">{text.title}</span>
              {text.detail && <span class="docs-example-detail">{text.detail}</span>}
            </p>
          )}
        </>
      )
    },
  }
}
