import { mountCodeTypes } from "@docs-sdk-dev/web/code-types"

/** Show the types twoslashTheme put in the page's code blocks, for pointer and keyboard readers. */
export function mount(signal: AbortSignal) {
  mountCodeTypes(signal)
}
