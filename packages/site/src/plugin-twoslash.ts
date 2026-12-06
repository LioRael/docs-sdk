import { createRequire } from "node:module"
import type { TwoslashOptions } from "@docs-sdk-dev/typescript/twoslash"
import type { NativeDocsTheme } from "@docs-sdk-dev/web/theme"
import "@docs-sdk-dev/web/twoslash.css"

/**
 * A theme plugin that shows TypeScript types in code blocks whose fence says `twoslash`. Readers point at an
 * identifier to see its type, and see queried types and the errors a block declares under their line. Types come
 * from Twoslash at build time, so pages ship no compiler. A block with an error it does not declare fails the build.
 * Needs `@docs-sdk-dev/typescript` installed next to this package.
 */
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
