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
    [href, rel, endpoint],
  )
  function warmNext() {
    if (rel !== "next" || attempt.current) return
    const route = new URL(href, location.origin)
    const url = new URL(endpoint, location.origin)
    if (
      route.origin !== location.origin ||
      url.origin !== location.origin ||
      url.username ||
      url.password
    )
      return
    url.hash = ""
    url.pathname = url.pathname.replace(/\/$/, "") + route.pathname.replace(/\/$/, "")
    const lifetime = new AbortController()
    attempt.current = lifetime
    void import("@docs-sdk-dev/web/internal/resource-scheduler")
      .then(async ({ scheduleResourceOperation }) => {
        const plan = await scheduleResourceOperation(
          document,
          {
            key: "next:public-island-plan:" + url.href,
            bytes: 4 * 1024,
            reason: "navigation",
            signal: lifetime.signal,
          },
          async (operation): Promise<IslandResource | null> => {
            const response = await fetch(url, {
              signal: AbortSignal.any([operation, AbortSignal.timeout(10_000)]),
              credentials: "omit",
              redirect: "error",
              priority: "low",
            })
            if (response.status === 404) return null
            if (!response.ok) throw new Error("Preview resources unavailable.")
            return (await response.json()) as IslandResource
          },
        )
        if (plan === undefined) {
          if (attempt.current === lifetime) attempt.current = null
          return
        }
        if (plan && !lifetime.signal.aborted) {
          const { createIslandPreloader } = await import("@docs-sdk-dev/web/islands")
          if (!lifetime.signal.aborted)
            createIslandPreloader(document, { signal: lifetime.signal }).preload(plan, "navigation")
        }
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
