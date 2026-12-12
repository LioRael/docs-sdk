import { createComponent, merge } from "solid-js"
import type { JSX } from "@solidjs/web"
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsTab,
  TabsPanel,
  createTabsController,
} from "@ui-sdk/solid/tabs"
import {
  SegmentedControl as SegmentedControlRoot,
  SegmentedControlIndicator,
  SegmentedControlItem,
  createSegmentedControlController,
} from "@ui-sdk/solid/segmented-control"
import {
  Accordion as Root,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
  createAccordionController,
} from "@ui-sdk/solid/accordion"

export const ContentTabs: {
  Root: typeof Tabs
  List: typeof TabsList
  Trigger: typeof TabsTab
  Panel: typeof TabsPanel
} = {
  Root<A extends string>(props: Parameters<typeof Tabs<A>>[0]) {
    return createComponent(Tabs<A>, merge(props, { "data-docs-content-tabs": "" }))
  },
  List(props) {
    const withIndicator = (children: JSX.Element) => [
      children,
      createComponent(TabsIndicator, { style: { position: "absolute" } }),
    ]
    return createComponent(
      TabsList,
      merge(props, {
        get children() {
          const children = props.children
          return typeof children === "function"
            ? (state: Parameters<typeof children>[0]) => withIndicator(children(state))
            : withIndicator(children)
        },
      }),
    )
  },
  Trigger: TabsTab,
  Panel: TabsPanel,
}
export const CodeGroup: typeof ContentTabs = {
  ...ContentTabs,
  Root<A extends string>(props: Parameters<typeof Tabs<A>>[0]) {
    return createComponent(
      ContentTabs.Root<A>,
      merge(props, {
        get class() {
          return props.class ? `docs-tabs ${props.class}` : "docs-tabs"
        },
        "data-docs-code-tabs": "",
      }),
    )
  },
}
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
export const Accordion: {
  Root: typeof Root
  Item: typeof AccordionItem
  Header: typeof AccordionHeader
  Trigger: typeof AccordionTrigger
  Panel: typeof AccordionPanel
} = {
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
