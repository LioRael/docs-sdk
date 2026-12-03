"use client"

import { Tabs, TabsList, TabsTab, TabsPanel, createTabsController } from "@ui-sdk/react/tabs"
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
} = { Root: Tabs, List: TabsList, Trigger: TabsTab, Panel: TabsPanel }
export const CodeGroup = ContentTabs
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
}

export { createChoiceBehavior } from "@docs-sdk-dev/web/choices"
export { createDimensionBehavior } from "@docs-sdk-dev/web/dimension"
