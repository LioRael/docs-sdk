"use client"

import Link, { type LinkProps } from "next/link.js"
import {
  createElement,
  useEffect,
  useRef,
  type AnchorHTMLAttributes,
  type ComponentType,
  type ReactNode,
} from "react"
import type { DocsLink } from "@docs-sdk-dev/react/server"
import type { IslandResource } from "@docs-sdk-dev/web/islands"

// Next exposes the same CommonJS default to NodeNext and bundlers with different declaration shapes.
const NativeLink = Link as unknown as ComponentType<
  LinkProps & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps>
>

/** A native App Router link that can warm the next page's public resource graph after intent. */
export function IslandNavigationLink({
  href,
  rel,
  endpoint,
  ...props
}: Parameters<DocsLink>[0] & { endpoint: string }): ReactNode {
  const attempt = useRef<AbortController>(null)
  useEffect(
    () => () => {
      attempt.current?.abort()
      attempt.current = null
    },
    [href, rel],
  )
  function warmNext() {
    if (rel !== "next" || attempt.current) return
    const route = new URL(href, location.origin)
    const url = new URL(endpoint, location.origin)
    if (route.origin !== location.origin || url.origin !== location.origin) return
    url.pathname = url.pathname.replace(/\/$/, "") + route.pathname.replace(/\/$/, "")
    const lifetime = new AbortController()
    attempt.current = lifetime
    void import("@docs-sdk-dev/web/islands")
      .then(async ({ canPreloadIslandResources, createIslandPreloader }) => {
        if (!canPreloadIslandResources(navigator) || lifetime.signal.aborted) {
          if (attempt.current === lifetime) attempt.current = null
          return
        }
        const response = await fetch(url, { signal: lifetime.signal, credentials: "omit" })
        if (response.status === 404) return
        if (!response.ok) throw new Error("Preview resources unavailable.")
        const plan: IslandResource = await response.json()
        if (!lifetime.signal.aborted)
          createIslandPreloader(document, { signal: lifetime.signal }).preload(plan, "navigation")
      })
      .catch(() => {
        if (attempt.current === lifetime) attempt.current = null
      })
  }
  return createElement(NativeLink, {
    ...props,
    href,
    rel,
    onPointerEnter: warmNext,
    onFocus: warmNext,
    onTouchStart: warmNext,
  })
}

export { PersistenceProvider } from "@docs-sdk-dev/react/client"
