import { createComponent, merge } from "solid-js"
import type { JSX } from "@solidjs/web"
import {
  SegmentedControl as SegmentedControlRoot,
  SegmentedControlIndicator,
  SegmentedControlItem,
  createSegmentedControlController as createSegmentedControlBehavior,
} from "@ui-sdk/solid/segmented-control"

export const SegmentedControl: {
  Root: typeof SegmentedControlRoot
  Item: typeof SegmentedControlItem
} = {
  // The indicator comes first so it paints behind the items and the default theme can slide it.
  Root<T extends string>(props: Parameters<typeof SegmentedControlRoot<T>>[0]) {
    return createComponent(
      SegmentedControlRoot<T>,
      merge(props, {
        "data-docs-segmented-control": "",
        get children() {
          const children = props.children
          const withIndicator = (content: JSX.Element) => [
            createComponent(SegmentedControlIndicator, {}),
            content,
          ]
          return typeof children === "function"
            ? (state: Parameters<typeof children>[0]) => withIndicator(children(state))
            : withIndicator(children)
        },
      }),
    )
  },
  Item: SegmentedControlItem,
}

export { createSegmentedControlBehavior }
