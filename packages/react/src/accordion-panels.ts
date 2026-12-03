"use client"

import { createElement, useEffect, useState } from "react"
import { accordionPanelValue, watchContentPanelAnchor } from "@docs-sdk-dev/web/choices"
import { Accordion, createAccordionBehavior } from "./choices.js"
import type { AccordionPanelsProps } from "./progressive-accordion.js"

export function AccordionPanels({
  surface,
  items,
  multiple,
  initialOpen,
  initialFocus,
}: AccordionPanelsProps) {
  const [controller] = useState(() => createAccordionBehavior<string>())
  useEffect(() => {
    const host = surface.current
    if (!host) return
    if (initialFocus !== undefined) controller.focus(initialFocus)
    const lifetime = new AbortController()
    watchContentPanelAnchor(
      host,
      (target) => accordionPanelValue(target, host),
      (value) => controller.isOpen(value) === true || controller.open(value) === true,
      lifetime.signal,
    )
    return () => lifetime.abort()
  }, [controller, initialFocus, surface])
  return createElement(
    Accordion.Root,
    { multiple, defaultValue: initialOpen, controller, "aria-label": "Accordion" },
    items.map((item) =>
      createElement(
        Accordion.Item,
        {
          key: item.value,
          value: item.value,
          id: item.anchor,
          ...{ "data-docs-accordion-value": item.value },
        },
        createElement(Accordion.Header, null, createElement(Accordion.Trigger, null, item.title)),
        createElement(
          Accordion.Panel,
          { keepMounted: true },
          createElement("div", null, item.content),
        ),
      ),
    ),
  )
}
