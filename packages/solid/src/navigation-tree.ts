import { createMemo, createComponent } from "solid-js"
import { Tree, type TreeItemData } from "@ui-sdk/solid/tree"
import type { NavigationPlacement } from "@docs-sdk-dev/core/reader"
import type { createNavigationBehavior } from "./navigation.js"

/** UI SDK supplies arrow keys, typeahead, expansion, focus and accessible tree positions in a hydrated host. */
export function InteractiveNavigationTree(props: {
  state: ReturnType<typeof createNavigationBehavior>
  label: string
  navigate?(route: string, placement: string): void
}) {
  const model = createMemo(() => {
    const routes = new Map<string, string>()
    function item(node: NavigationPlacement): TreeItemData {
      if (node.route) routes.set(node.id, node.route)
      return {
        value: node.id,
        label: node.title,
        href: node.route,
        children: node.children?.map(item),
      }
    }
    return { items: props.state.nodes.map(item), routes }
  })
  return createComponent(Tree<"none">, {
    mode: "none",
    get "aria-label"() {
      return props.label
    },
    get items() {
      return model().items
    },
    get current() {
      return props.state.current?.id
    },
    get defaultExpanded() {
      return props.state.expanded
    },
    onAction(value, { event }) {
      const route = model().routes.get(value)
      if (
        !props.navigate ||
        !route ||
        (event instanceof MouseEvent &&
          (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey))
      )
        return
      event?.preventDefault()
      props.navigate(route, value)
    },
  })
}
