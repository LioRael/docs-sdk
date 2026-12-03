import type { JSX } from "@solidjs/web"

export interface CalloutProps {
  /** Heading displayed above the message. */
  title: string
  /** Context or instructions for the reader. */
  children: JSX.Element
}

export function Callout(props: CalloutProps) {
  return (
    <aside class="callout">
      <strong>{props.title}</strong>
      <div>{props.children}</div>
    </aside>
  )
}
