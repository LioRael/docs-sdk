"use client"

import { createElement, useEffect } from "react"
import { createRoot } from "react-dom/client"
import { Button } from "@ui-sdk/react/button"
import { mountContentIslands, type IslandLoader, type IslandOptions } from "@docs-sdk-dev/web/islands"

export function useIslands(root: { current: ParentNode | null }, registry: Readonly<Record<string, IslandLoader>>,
  options: Omit<IslandOptions, "signal">) {
  useEffect(() => {
    if (!root.current) return
    const lifetime = new AbortController()
    mountContentIslands(root.current, registry, { ...options, signal: lifetime.signal }, (host, label, activate) => {
      const control = createRoot(host)
      control.render(createElement(Button, { onClick: event => activate(event.currentTarget) }, label))
      return () => control.unmount()
    })
    return () => lifetime.abort()
  }, [root, registry, options])
}
