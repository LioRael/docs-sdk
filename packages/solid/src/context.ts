import { dynamic } from "@solidjs/web"
import { createEditions, editionParts, type EditionPart, type EditionText, type Manifest } from "@docs-sdk-dev/core/reader"

export function createDimensionBehavior(manifest: Manifest) {
  const policy = manifest.dimensionPolicy
  const editions = createEditions(manifest.documents, { dimensions: policy?.order, editions: policy, declarations: manifest.dimensionDeclarations, preferences: manifest.preferences })
  return {
    runtime: editions.runtime,
    inspect: editions.runtime.inspect,
    choices: editions.runtime.choices,
    subscribe: editions.runtime.subscribe,
    state: editions.state,
    parts(page: Manifest["documents"][number], text?: EditionText) { return editionParts(editions.state(page), text, policy?.order) },
    select(page: Manifest["documents"][number], dimension: string, value: string, navigate: (route: string) => void) {
      const axis = editions.runtime.registry.definitions(page.identity).find(axis => axis.name === dimension)
      if (axis?.kind === "preference") {
        const choice = editions.runtime.choices(page.identity, dimension, { edition: page.identity.dimensions }).find(choice => choice.value === value)
        if (choice?.available) editions.runtime.select(page.identity, dimension, value, { edition: page.identity.dimensions })
        return { value, current: !!choice?.available}
      }
      const choice = editions.switch(page, dimension, value)
      if (choice.route) {
        if (axis?.values.includes(value)) editions.runtime.select(page.identity, dimension, value, { edition: page.identity.dimensions })
        navigate(choice.route)
      }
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
