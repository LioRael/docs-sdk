"use client"

import { createElement, useEffect, useRef, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { Button } from "@ui-sdk/react/button"
import { createAnchorNavigationBehavior, isPrimaryNavigation } from "@docs-sdk-dev/web/anchor-navigation"
import { createScrollSpyBehavior } from "@docs-sdk-dev/web/scroll-spy"
import type { IslandLoader, IslandOptions } from "@docs-sdk-dev/web/islands"

export function ScrollSpy({ scrollRoot }: { scrollRoot?: { current: HTMLElement | null } } = {}): ReactNode {
  const marker = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const surface = marker.current?.closest<HTMLElement>("[data-docs-page]")
    if (!surface) return
    const scroller = scrollRoot?.current ?? undefined
    const lifetime = new AbortController()
    const anchors = createAnchorNavigationBehavior({ surface, scrollRoot: scroller })
    createScrollSpyBehavior({ surface, scrollRoot: scroller, observeChanges: true, signal: lifetime.signal,
      links: () => Array.from(surface.querySelectorAll<HTMLAnchorElement>("[data-docs-toc] a[href^='#']"))
        .filter(link => link.closest("[data-docs-page]") === surface),
    })
    surface.addEventListener("click", event => {
      if (event.defaultPrevented || !isPrimaryNavigation(event) || !(event.target instanceof Element)) return
      const link = event.target.closest<HTMLAnchorElement>("[data-docs-toc] a[href^='#']")
      if (!link || link.closest("[data-docs-page]") !== surface) return
      if (anchors.openLocalFragment(link.hash)) event.preventDefault()
    }, { signal: lifetime.signal })
    return () => lifetime.abort()
  }, [scrollRoot])
  return createElement("span", { ref: marker, hidden: true })
}

export function useIslands(root: { current: ParentNode | null }, registry: Readonly<Record<string, IslandLoader>>,
  options: Omit<IslandOptions, "signal">) {
  useEffect(() => {
    const surface = root.current
    if (!surface?.querySelector("[data-docs-island]")) return
    const lifetime = new AbortController()
    void import("@docs-sdk-dev/web/islands").then(({ mountContentIslands }) => {
      if (lifetime.signal.aborted) return
      mountContentIslands(surface, registry, { ...options, signal: lifetime.signal }, (host, label, activate) => {
        const control = createRoot(host)
        control.render(createElement(Button, { onClick: event => activate(event.currentTarget) }, label))
        return () => control.unmount()
      })
    }).catch(error => {
      if (!lifetime.signal.aborted) console.error("Could not start documentation islands.", error)
    })
    return () => lifetime.abort()
  }, [root, registry, options])
}
