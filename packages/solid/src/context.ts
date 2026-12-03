import { dynamic } from "@solidjs/web"
import type { EditionPart } from "@docs-sdk-dev/core/reader"

export { createDimensionBehavior } from "@docs-sdk-dev/web/dimension"
export { createContextBridge } from "@docs-sdk-dev/web/context-bridge"

const Link = dynamic(() => "a" as const)
const Text = dynamic(() => "span" as const)

export function DimensionOption(props: { part: EditionPart }) {
  const { part } = props
  return (part.element === "a" ? Link : Text)({ ...part.attrs, children: part.text })
}
export const DimensionSwitcher = {
  Root: dynamic(() => "nav" as const),
  Options: dynamic(() => "ul" as const),
  Trigger: dynamic(() => "summary" as const),
  Option: DimensionOption,
}
