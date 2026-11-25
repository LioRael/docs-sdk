import type { JSX } from "@solidjs/web"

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
    <details class="doc-disclosure" open={props.defaultOpen}>
      <summary>{props.title}</summary>
      {props.children}
    </details>
  )
}
