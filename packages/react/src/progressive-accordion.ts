"use client"

import {
  createElement,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from "react"

export interface Disclosure {
  value: string
  anchor?: string
  title: string
  content: ReactNode
}

export interface AccordionPanelsProps {
  surface: RefObject<HTMLDivElement | null>
  items: readonly Disclosure[]
  multiple: boolean
  initialOpen: string[]
  initialFocus?: string
}

export function ProgressiveAccordion({
  attributes,
  items,
  multiple,
  fallback,
}: {
  attributes: Record<string, unknown>
  items: readonly Disclosure[]
  multiple: boolean
  fallback: ReactNode
}): ReactNode {
  const surface = useRef<HTMLDivElement>(null)
  const [loaded, setLoaded] = useState<{
    Panels: ComponentType<AccordionPanelsProps>
    initialOpen: string[]
    initialFocus?: string
  }>()
  useEffect(() => {
    let active = true
    void import("./accordion-panels.js").then(
      ({ AccordionPanels }) => {
        const host = surface.current
        if (!active || !host) return
        const initialOpen = Array.from(
          host.querySelectorAll<HTMLDetailsElement>(
            ":scope > details[open][data-docs-accordion-value]",
          ),
        ).map((detail) => detail.getAttribute("data-docs-accordion-value")!)
        const focused = host.ownerDocument.activeElement
        const detail = focused?.tagName === "SUMMARY" ? focused.parentElement : undefined
        const initialFocus =
          detail?.parentElement === host ? detail.dataset.docsAccordionValue : undefined
        setLoaded({ Panels: AccordionPanels, initialOpen, initialFocus })
      },
      () => {},
    )
    return () => {
      active = false
    }
  }, [])
  return createElement(
    "div",
    { ...attributes, ref: surface },
    loaded
      ? createElement(loaded.Panels, {
          surface,
          items,
          multiple,
          initialOpen: loaded.initialOpen,
          initialFocus: loaded.initialFocus,
        })
      : fallback,
  )
}
