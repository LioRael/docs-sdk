import type { JSX } from "@solidjs/web"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/solid/collapsible"
interface DisclosureProps {
  /** Text of the disclosure summary. */
  title: string
  /** Content revealed when the disclosure opens. */
  children: JSX.Element
  /** Whether the disclosure starts expanded. */
  defaultOpen?: boolean
}

export function Disclosure(props: DisclosureProps) {
  return (
    <Collapsible class="doc-disclosure" defaultOpen={props.defaultOpen}>
      <CollapsibleTrigger>{props.title}</CollapsibleTrigger>
      <CollapsiblePanel>{props.children}</CollapsiblePanel>
    </Collapsible>
  )
}
