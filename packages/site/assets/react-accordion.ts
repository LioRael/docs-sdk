import { createElement, useLayoutEffect } from "react"
import { createRoot } from "react-dom/client"
import { Accordion, createAccordionBehavior } from "@docs-sdk-dev/react/client"
import { accordionPanelValue, watchContentPanelAnchor } from "@docs-sdk-dev/web/choices"

export function mountAccordions(signal: AbortSignal) {
  if (signal.aborted) return
  const groups = document.querySelectorAll<HTMLElement>("[data-docs-accordions]")
  for (const host of Array.from(groups).reverse()) {
    if (host.closest("[data-docs-react-native]")) continue
    const items = [...host.querySelectorAll<HTMLDetailsElement>(":scope > details")].flatMap(
      (detail, index) => {
        const summary = detail.querySelector(":scope > summary")
        if (!summary) return []
        return [
          {
            value: detail.dataset.docsAccordionValue ?? String(index),
            id: detail.id || undefined,
            open: detail.open,
            title: summary.textContent,
            content: Array.from(detail.childNodes).filter((node) => node !== summary),
          },
        ]
      },
    )
    if (!items.length) continue
    const controller = createAccordionBehavior<string>()
    const root = createRoot(host)
    function Panels() {
      useLayoutEffect(() => {
        const lifetime = new AbortController()
        watchContentPanelAnchor(
          host,
          (target) => accordionPanelValue(target, host),
          (value) => controller.isOpen(value) === true || controller.open(value) === true,
          lifetime.signal,
        )
        return () => lifetime.abort()
      }, [])
      return createElement(
        Accordion.Root,
        {
          controller,
          multiple: host.dataset.docsAccordions === "multiple",
          defaultValue: items.filter(({ open }) => open).map(({ value }) => value),
        },
        items.map(({ id, title, value, content }) =>
          createElement(
            Accordion.Item,
            { key: value, id, value, ...{ "data-docs-accordion-value": value } },
            createElement(Accordion.Header, null, createElement(Accordion.Trigger, null, title)),
            createElement(
              Accordion.Panel,
              { keepMounted: true },
              createElement("div", {
                ref: (element: HTMLDivElement | null) => {
                  element?.append(...content)
                },
              }),
            ),
          ),
        ),
      )
    }
    root.render(createElement(Panels))
    signal.addEventListener("abort", () => root.unmount(), { once: true })
  }
}
