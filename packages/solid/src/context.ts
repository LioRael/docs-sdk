import { dynamic } from "@solidjs/web"
import { createEditions, editionParts, type EditionPart, type EditionText, type Manifest } from "@docs-sdk-dev/core/reader"

export function createDimensionBehavior(manifest: Manifest) {
  const policy = manifest.dimensionPolicy
  const editions = createEditions(manifest.documents, { dimensions: policy?.order, editions: policy })
  return {
    state: editions.state,
    parts(page: Manifest["documents"][number], text?: EditionText) { return editionParts(editions.state(page), text, policy?.order) },
    select(page: Manifest["documents"][number], dimension: string, value: string, navigate: (route: string) => void) {
      const choice = editions.switch(page, dimension, value)
      if (choice.route) navigate(choice.route)
      return choice
    },
  }
}

const Link = dynamic(() => "a" as const)
const Text = dynamic(() => "span" as const)
export function DimensionOption(props: { part: EditionPart }) {
  const { part } = props
  return (part.element === "a" ? Link : Text)({ ...part.attrs, children: part.text })
}
export const DimensionSwitcher = { Root: dynamic(() => "nav" as const), Options: dynamic(() => "ul" as const),
  Trigger: dynamic(() => "summary" as const), Option: DimensionOption }
