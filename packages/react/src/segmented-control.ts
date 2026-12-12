"use client"

import { createElement, Fragment, type ComponentProps, type ReactNode } from "react"
import {
  SegmentedControl as SegmentedControlRoot,
  SegmentedControlIndicator,
  SegmentedControlItem,
  createSegmentedControlController as createSegmentedControlBehavior,
} from "@ui-sdk/react/segmented-control"

export const SegmentedControl: {
  Root: typeof SegmentedControlRoot
  Item: typeof SegmentedControlItem
} = {
  // The indicator comes first so it paints behind the items and the default theme can slide it.
  Root<T extends string>({ children, ...props }: ComponentProps<typeof SegmentedControlRoot<T>>) {
    const withIndicator = (content: ReactNode) =>
      createElement(Fragment, null, createElement(SegmentedControlIndicator), content)
    return createElement(SegmentedControlRoot<T>, {
      ...props,
      ...{ "data-docs-segmented-control": "" },
      children:
        typeof children === "function"
          ? (state) => withIndicator(children(state))
          : withIndicator(children),
    })
  },
  Item: SegmentedControlItem,
}

export { createSegmentedControlBehavior }
