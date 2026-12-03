import { createMemo, createComponent } from "solid-js"
import { Tree } from "@ui-sdk/solid/tree"
import { createNavigationTreeModel, type NavigationTreeInput } from "@docs-sdk-dev/web/navigation"

/** UI SDK supplies arrow keys, typeahead, expansion, focus and accessible tree positions in a hydrated host. */
export function InteractiveNavigationTree(
  props: NavigationTreeInput & {
    label?: string
    navigate?(route: string, placement: string): void
  },
) {
  const model = createMemo(() => createNavigationTreeModel(props))
  return createComponent(Tree<"none">, {
    mode: "none",
    get "aria-label"() {
      return props.label ?? "Documentation"
    },
    get items() {
      return model().items
    },
    get current() {
      return model().current
    },
    get defaultExpanded() {
      return model().expanded
    },
    onAction(value, { event }) {
      model().activate(value, event, props.navigate)
    },
  })
}
