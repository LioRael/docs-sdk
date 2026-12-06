import { createRequire } from "node:module"
import type { TwoslashOptions } from "@docs-sdk-dev/typescript/twoslash"
import type { NativeDocsTheme } from "@docs-sdk-dev/web/theme"
import "@docs-sdk-dev/web/twoslash.css"

export function twoslash(
  options: TwoslashOptions = {},
): Pick<NativeDocsTheme<never>, "annotateCode"> {
  let annotate: NativeDocsTheme<never>["annotateCode"]
  return {
    annotateCode(block) {
      if (!annotate) {
        const compiler = createRequire(import.meta.url)(
          "@docs-sdk-dev/typescript/twoslash",
        ) as typeof import("@docs-sdk-dev/typescript/twoslash")
        annotate = compiler.createTwoslashAnnotator(options)
      }
      return annotate(block)
    },
  }
}
