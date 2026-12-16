import { createRequire } from "node:module"
import type { TwoslashOptions } from "@docs-sdk-dev/typescript/twoslash"
import type { SolidDocsTheme } from "./theme.js"

export type { TwoslashOptions } from "@docs-sdk-dev/typescript/twoslash"

/**
 * A theme plugin that shows TypeScript types in code blocks whose fence says `twoslash`. Readers point at an
 * identifier to see its type, and see queried types and the errors a block declares under their line. Types come
 * from Twoslash at build time, so pages ship no compiler. A block with an error it does not declare fails the build.
 * Needs `@docs-sdk-dev/typescript` installed next to this package.
 * @deprecated For Site, activate the TwoSlash Extension with `docs add twoslash` instead.
 */
export function twoslashTheme(options: TwoslashOptions = {}): SolidDocsTheme {
  let annotate: SolidDocsTheme["annotateCode"]
  return {
    annotateCode(block) {
      // Published pages already carry annotations. Keep the compiler out of the request renderer.
      if (!annotate) {
        const load = createRequire(import.meta.url)
        const compiler = load(
          "@docs-sdk-dev/typescript/twoslash",
        ) as typeof import("@docs-sdk-dev/typescript/twoslash")
        annotate = compiler.createTwoslashAnnotator(options)
      }
      return annotate(block)
    },
  }
}
