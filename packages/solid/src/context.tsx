import { createMemo } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import type { DimensionPreferenceProps } from "@docs-sdk-dev/web/dimension"
import type { EditionPart } from "@docs-sdk-dev/core"

export { createDimensionBehavior } from "@docs-sdk-dev/web/dimension"
export {
  createContextBridge,
  createBrowserContextBridge,
  createContextSnapshot,
  createRequestContextSnapshot,
  type ContextSnapshot,
} from "@docs-sdk-dev/web/context-bridge"
export {
  createBrowserPersistence,
  createCookiePersistenceAdapter,
} from "@docs-sdk-dev/web/persistence"

const Link = dynamic(() => "a" as const)
const Text = dynamic(() => "span" as const)

export function DimensionOption(props: { part: EditionPart }) {
  const rendered = createMemo(() => {
    const { part } = props
    return (part.element === "a" ? Link : Text)({ ...part.attrs, children: part.text })
  })
  return <>{rendered()}</>
}
function Preference(props: DimensionPreferenceProps & { leading?: JSX.Element }) {
  const drawer = () => props.placement === "drawer"
  return (
    <nav
      data-docs-hide-single={props.hideSingle ? "" : undefined}
      hidden={
        !(props.available ?? props.choices.length) ||
        (props.hideSingle && props.choices.filter((c) => c.available !== false).length < 2)
      }
      data-slot="edition-dimension"
      class={
        props.placement === "header" || drawer()
          ? "docs-reading-preference docs-header-select"
          : "docs-reading-preference"
      }
      data-docs-kind="preference"
      data-docs-switcher={props.name}
      data-docs-preference-placement={props.placement}
      data-dimension={props.name}
      aria-label={props.label}
    >
      {props.placement !== "header" && (
        <span class={drawer() ? "docs-mobile-menu-label" : undefined}>{props.label}</span>
      )}
      <ul class="docs-preference-fallback" data-docs-dimension-label={props.label}>
        {props.available === false &&
          props.placement === "header" &&
          !props.choices.some((choice) => choice.current) && (
            <li>
              {props.leading}
              <span data-slot="edition-choice" />
            </li>
          )}
        {props.choices
          .filter((choice) => choice.current)
          .map((choice) => (
            <li>
              {props.leading}
              <span data-slot="edition-choice" data-unavailable={choice.available ? undefined : ""}>
                {props.valueLabel?.(choice.value) ?? choice.value}
              </span>
            </li>
          ))}
      </ul>
    </nav>
  )
}

export const DimensionSwitcher = {
  Preference,
  Root: dynamic(() => "nav" as const),
  Options: dynamic(() => "ul" as const),
  Trigger: dynamic(() => "summary" as const),
  Option: DimensionOption,
}
