"use client"

import { createElement, useEffect, useMemo, useRef } from "react"
import { createRoot } from "react-dom/client"
import { Button } from "@ui-sdk/react/button"
import type { IslandLoader, IslandOptions } from "@docs-sdk-dev/web/islands"
import { useIslandContext } from "./context.js"

export function useIslands(
  root: { current: ParentNode | null },
  registry: Readonly<Record<string, IslandLoader>> | undefined,
  options: Omit<IslandOptions, "signal">,
) {
  const mounted = useRef<
    ReturnType<typeof import("@docs-sdk-dev/web/islands").mountContentIslands> | undefined
  >(undefined)
  useEffect(() => {
    const surface = root.current
    if (!surface?.querySelector("[data-docs-island], [data-docs-scope]")) return
    const lifetime = new AbortController()
    void import("@docs-sdk-dev/web/islands")
      .then(({ mountContentIslands }) => {
        if (lifetime.signal.aborted) return
        mounted.current = mountContentIslands(
          surface,
          registry ?? {},
          { ...options, signal: lifetime.signal },
          (host, label, activate) => {
            const control = createRoot(host)
            control.render(
              createElement(Button, { onClick: (event) => activate(event.currentTarget) }, label),
            )
            return () => queueMicrotask(() => control.unmount())
          },
        )
      })
      .catch((error) => {
        if (!lifetime.signal.aborted) console.error("Could not start documentation islands.", error)
      })
    return () => {
      lifetime.abort()
      mounted.current = undefined
    }
  }, [root, registry, options])
  return mounted
}

/** Attach a host-generated registry to the current document's own surface. */
export function RegisteredIslands({
  registry,
}: {
  registry: Readonly<Record<string, IslandLoader>>
}) {
  const root = useRef<HTMLElement | null>(null)
  const context = useIslandContext()
  const options = useMemo(
    () => ({
      contextValues: context?.contentValues,
      context:
        context &&
        ((name: string, wrapper: HTMLElement, signal: AbortSignal) =>
          context(name, undefined, signal, {
            section: wrapper.closest<HTMLElement>("[data-docs-context-section]")?.dataset
              .docsContextSection,
            example: wrapper.closest<HTMLElement>("[data-docs-example-name]")?.dataset
              .docsExampleName,
          })),
      onError: (error: unknown, name: string) =>
        console.error("Could not load the " + name + " component; showing its text.", error),
    }),
    [context],
  )
  useIslands(root, registry, options)
  return createElement("span", {
    hidden: true,
    ref: (marker: HTMLSpanElement | null) => {
      root.current = marker?.closest<HTMLElement>("[data-docs-page]") ?? null
    },
  })
}
