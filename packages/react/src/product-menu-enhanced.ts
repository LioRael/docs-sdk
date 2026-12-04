"use client"

import { createElement, useEffect, useRef, type MouseEvent, type ReactNode } from "react"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@ui-sdk/react/navigation-menu"
import type { ProductLink } from "./product-menu.js"

export function EnhancedProductMenu({
  active,
  options,
  label,
  title,
  mobile,
  open,
  focus,
  select,
}: {
  active: string
  options: readonly (ProductLink & { children: ReactNode })[]
  label: string
  title: string
  mobile?: boolean
  open: boolean
  focus: boolean
  select(value: string, event: MouseEvent): void
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (focus) trigger.current?.focus()
  }, [focus])
  return createElement(
    NavigationMenu,
    { "aria-label": label, defaultValue: open ? "links" : null, openOnHover: !mobile },
    createElement(
      NavigationMenuList,
      { className: "docs-header-menu-list" },
      createElement(
        NavigationMenuItem,
        { value: "links" },
        createElement(
          NavigationMenuTrigger,
          { className: "docs-header-menu-trigger", "aria-label": label, ref: trigger },
          title,
        ),
        createElement(
          NavigationMenuContent,
          {
            align: "start",
            alignOffset: mobile ? 0 : -12,
            sideOffset: 6,
            className: "docs-header-menu-panel",
          },
          createElement(
            "ul",
            { className: "docs-header-menu-list" },
            options.map((option) =>
              createElement(
                "li",
                { key: option.id },
                createElement(
                  NavigationMenuLink,
                  {
                    className: "docs-header-menu-link",
                    href: option.route,
                    current: option.id === active,
                    ...{ "data-docs-product": option.id, "data-docs-choice": option.id },
                    onClick: (event) => select(option.id, event),
                  },
                  option.children,
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  )
}
