import { Tabs, TabsList, TabsTab, TabsPanel, createTabsController } from "@ui-sdk/solid/tabs"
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
} = { Root: Tabs, List: TabsList, Trigger: TabsTab, Panel: TabsPanel }
export const CodeGroup: typeof ContentTabs = ContentTabs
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
}

export { createChoiceBehavior } from "@docs-sdk-dev/web/choices"
