import type { JSX } from "@solidjs/web"

export const Callout = {
  Root(props: {
    children: JSX.Element
    class?: string
    type?: "note" | "tip" | "important" | "warning" | "danger"
  }) {
    return (
      <aside
        role="note"
        data-docs-callout=""
        data-docs-callout-type={props.type}
        class={props.class}
      >
        {props.children}
      </aside>
    )
  },
  Title(props: JSX.IntrinsicElements["strong"]) {
    return <strong data-docs-callout-title="" {...props} />
  },
  Content(props: JSX.IntrinsicElements["div"]) {
    return <div data-docs-callout-content="" {...props} />
  },
}
