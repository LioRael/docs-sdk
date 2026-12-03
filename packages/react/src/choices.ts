"use client"

import { Tabs, TabsList, TabsTab, TabsPanel } from "@ui-sdk/react/tabs"
import {
  Accordion as Root,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@ui-sdk/react/accordion"

export const ContentTabs = { Root: Tabs, List: TabsList, Trigger: TabsTab, Panel: TabsPanel }
export const CodeGroup = ContentTabs
export const Accordion = {
  Root,
  Item: AccordionItem,
  Header: AccordionHeader,
  Trigger: AccordionTrigger,
  Panel: AccordionPanel,
}
export { createChoiceBehavior } from "@docs-sdk-dev/web/choices"
export { createDimensionBehavior } from "@docs-sdk-dev/web/dimension"
