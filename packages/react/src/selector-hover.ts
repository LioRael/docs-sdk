"use client"

import { useEffect } from "react"

export function SelectorHover() {
  useEffect(() => {
    const root = document.documentElement
    const pointer = matchMedia(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
    )
    const lifetime = new AbortController()
    let loading = false
    function enabled() {
      return (
        !root.matches("[data-docs-ui-motion-off], [data-docs-motion-reduced]") &&
        !root.matches('[data-docs-preset]:not([data-docs-preset="default"])')
      )
    }
    function activate(event: PointerEvent) {
      if (
        loading ||
        event.pointerType === "touch" ||
        !pointer.matches ||
        !enabled() ||
        !(event.target instanceof Element) ||
        !event.target.closest(
          "[data-docs-select-trigger], [data-docs-select-options], .outline [data-docs-toc], .islands-compact-outline [data-docs-toc]",
        )
      )
        return
      loading = true
      void import("@docs-sdk-dev/web/internal/navigation-hover")
        .then(({ mountNavigationHover }) => {
          if (lifetime.signal.aborted) return
          document.removeEventListener("pointerover", activate)
          mountNavigationHover(lifetime.signal, event, { frameworkSurfacesOnly: true, enabled })
        })
        .catch(() => {
          loading = false
        })
    }
    document.addEventListener("pointerover", activate, { passive: true, signal: lifetime.signal })
    return () => lifetime.abort()
  }, [])
  return null
}
