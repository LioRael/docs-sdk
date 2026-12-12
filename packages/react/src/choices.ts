"use client"

import { createElement, Fragment, type ComponentProps, type ReactNode } from "react"
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsTab,
  TabsPanel,
  createTabsController,
} from "@ui-sdk/react/tabs"
import {
  SegmentedControl as SegmentedControlRoot,
  SegmentedControlIndicator,
  SegmentedControlItem,
  createSegmentedControlController,
} from "@ui-sdk/react/segmented-control"
import {
  Accordion as Root,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
  createAccordionController,
} from "@ui-sdk/react/accordion"

export const ContentTabs: {
  Root: typeof Tabs
  List: typeof TabsList
  Trigger: typeof TabsTab
  Panel: typeof TabsPanel
} = {
  Root<A extends string>(props: ComponentProps<typeof Tabs<A>>) {
    return createElement(Tabs<A>, { ...props, ...{ "data-docs-content-tabs": "" } })
  },
  List({ children, ...props }) {
    const withIndicator = (content: ReactNode) =>
      createElement(
        Fragment,
        null,
        content,
        createElement(TabsIndicator, {
          style: { position: "absolute" },
        }),
      )
    return createElement(TabsList, {
      ...props,
      children:
        typeof children === "function"
          ? (state) => withIndicator(children(state))
          : withIndicator(children),
    })
  },
  Trigger: TabsTab,
  Panel: TabsPanel,
}
export const CodeGroup: typeof ContentTabs = {
  ...ContentTabs,
  Root<A extends string>({ className, ...props }: ComponentProps<typeof Tabs<A>>) {
    return createElement(ContentTabs.Root<A>, {
      ...props,
      ...{ "data-docs-code-tabs": "" },
      className: className ? `docs-tabs ${className}` : "docs-tabs",
    })
  },
}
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
export const Accordion = {
  Root,
  Item: AccordionItem,
  Header: AccordionHeader,
  Trigger: AccordionTrigger,
  Panel: AccordionPanel,
}
export {
  createTabsController as createContentTabsBehavior,
  createAccordionController as createAccordionBehavior,
  createSegmentedControlController as createSegmentedControlBehavior,
}

export { createChoiceBehavior } from "@docs-sdk-dev/web/choices"
export { createDimensionBehavior } from "@docs-sdk-dev/web/dimension"
