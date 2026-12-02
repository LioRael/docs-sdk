import { dynamic } from "@solidjs/web"

const Link = dynamic(() => "a" as const)
export function OutlineLink(props: { entry: { anchor: string; text: string; level: number } }) {
  return Link({ get href() { return "#" + encodeURIComponent(props.entry.anchor) },
    get "data-level"() { return props.entry.level }, get children() { return props.entry.text } })
}
export const Outline = { Root: dynamic(() => "nav" as const), List: dynamic(() => "ol" as const),
  Item: dynamic(() => "li" as const), Label: OutlineLink }

export { createScrollSpyBehavior } from "./scroll-spy.js"
