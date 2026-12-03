import { createTwoslashAnnotator, type TwoslashOptions } from "@docs-sdk-dev/typescript/twoslash"
import type { SolidDocsTheme } from "./theme.js"

export type { TwoslashOptions } from "@docs-sdk-dev/typescript/twoslash"

/**
 * A theme plugin that shows TypeScript types in code blocks whose fence says `twoslash`, as in ```ts twoslash.
 * Readers point at an identifier to see its type, and see the types queried with `// ^?` and the errors declared with
 * `// @errors` under their line. Types come from Twoslash at build time, so pages ship no compiler. A block with an
 * error it does not declare fails the build. Needs `@docs-sdk-dev/typescript` installed next to this package.
 */
export function twoslashTheme(options: TwoslashOptions = {}): SolidDocsTheme {
  return { annotateCode: createTwoslashAnnotator(options) }
}
