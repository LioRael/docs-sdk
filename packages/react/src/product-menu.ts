"use client"

import {
  createElement,
  Fragment,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from "react"
import { isPrimaryNavigation } from "@docs-sdk-dev/web/anchor-navigation"
import { useContextSurface } from "./context.js"

export type ProductLink = { id: string; title: string; description?: string; route: string }

export interface ProductMenuProps {
  semantic?: boolean
  active: string
  options: readonly ProductLink[]
  label: string
  title: string
  mobile?: boolean
  mobileLabel: string
  brand?: { href: string; title: string; compact?: string }
}

function useProductPreference(semantic: boolean) {
  const surface = useContextSurface()
  const root =
    semantic && surface?.contract.dimensionBindings?.product !== undefined
      ? surface.root
      : undefined
  const preferred = useSyncExternalStore(
    (change) => root?.subscribeResolution(["product"], change) ?? (() => {}),
    () => root?.resolution("product").persisted,
    () => undefined,
  )
  return {
    preferred,
    select(value: string, event: MouseEvent) {
      if (
        root?.canSet?.("product") &&
        root.options("product")?.includes(value) &&
        isPrimaryNavigation(event.nativeEvent)
      )
        root.set("product", value)
    },
  }
}

export function ProductMenu({
  semantic = true,
  active,
  options,
  label,
  title,
  mobile,
  mobileLabel,
  brand,
}: ProductMenuProps) {
  const { preferred, select } = useProductPreference(semantic)
  const fallback = useRef<HTMLDetailsElement>(null)
  const [enhanced, setEnhanced] = useState<{
    Menu: typeof import("./product-menu-enhanced.js").EnhancedProductMenu
    open: boolean
    focus: boolean
  }>()
  useEffect(() => {
    let mounted = true
    void import("./product-menu-enhanced.js").then(
      ({ EnhancedProductMenu }) => {
        const details = fallback.current
        if (mounted && details)
          setEnhanced({
            Menu: EnhancedProductMenu,
            open: details.open,
            focus: details.contains(document.activeElement),
          })
      },
      () => {
        // The native disclosure stays functional if the enhancement cannot load.
      },
    )
    return () => {
      mounted = false
    }
  }, [])

  const retained = options.find((option, index) => index > 0 && option.id === preferred)
  const home = retained?.route ?? brand?.href
  const text = (option: ProductLink) =>
    createElement(
      Fragment,
      null,
      createElement("strong", null, option.title),
      option.description && createElement("small", null, option.description),
    )
  const contents = enhanced
    ? createElement(enhanced.Menu, {
        active,
        options: options.map((option) => ({ ...option, children: text(option) })),
        label,
        title,
        mobile,
        open: enhanced.open,
        focus: enhanced.focus,
        select,
      })
    : createElement(
        "details",
        {
          ref: fallback,
          "data-docs-header-menu": mobile ? "drawer" : "",
          "data-docs-reading-choice": semantic ? "product" : undefined,
          "data-docs-products-fallback": "",
        },
        createElement(
          "summary",
          { className: "docs-header-menu-trigger", "aria-label": label },
          title,
        ),
        createElement(
          "div",
          { className: "docs-header-menu-panel" },
          options.map((option) =>
            createElement(
              "a",
              {
                key: option.id,
                className: "docs-header-menu-link",
                href: option.route,
                "aria-current": option.id === active ? "page" : undefined,
                "data-docs-product": semantic ? option.id : undefined,
                "data-docs-choice": option.id,
                onClick: (event) => select(option.id, event),
              },
              text(option),
            ),
          ),
        ),
      )
  return createElement(
    Fragment,
    null,
    createElement(
      "div",
      {
        className: "docs-header-menu docs-product-brand",
        "data-docs-nav": mobile ? undefined : "product",
      },
      mobile && createElement("p", { className: "docs-mobile-menu-label" }, mobileLabel),
      brand?.compact &&
        createElement(
          "a",
          { className: "brand", href: home, "data-docs-resume-product": "" },
          brand.compact,
        ),
      contents,
    ),
    brand &&
      createElement(
        "a",
        { className: "brand docs-mobile-brand", href: home, "data-docs-mobile-resume-product": "" },
        brand.title,
      ),
  )
}
