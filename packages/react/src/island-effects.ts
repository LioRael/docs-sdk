"use client"

import { createElement, useEffect } from "react"
import { createRoot } from "react-dom/client"
import { Button } from "@ui-sdk/react/button"
import type { IslandLoader, IslandOptions } from "@docs-sdk-dev/web/islands"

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
