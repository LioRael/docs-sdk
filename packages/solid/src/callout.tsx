import { dynamic, type JSX } from "@solidjs/web"

export const Callout = {
  Root(props: { children: JSX.Element; class?: string }) {
    return (
      <aside role="note" data-docs-callout="" class={props.class}>
        {props.children}
      </aside>
    )
  },
  Title: dynamic(() => "strong" as const),
  Content: dynamic(() => "div" as const),
}
