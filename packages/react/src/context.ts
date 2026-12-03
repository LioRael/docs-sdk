"use client"

import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import type { ContentScope, Context } from "@docs-sdk-dev/core"
import type { ContextController, PublishedContext } from "@docs-sdk-dev/core/context"
import { browserContextStorage, createContextBridge } from "@docs-sdk-dev/web/context-bridge"

const Surface = createContext<ReturnType<typeof createContextBridge> | undefined>(undefined)

export function ContextSurface({
  contract,
  edition,
  children,
}: {
  contract: PublishedContext
  edition: Record<string, string>
  children: ReactNode
}) {
  const [surface, setSurface] = useState<ReturnType<typeof createContextBridge>>()
  useEffect(() => {
    const lifetime = new AbortController()
    const urlKeys = contract.keys.filter(
      (key) =>
        key.writable !== false &&
        key.url !== false &&
        key.values?.every((value) => typeof value === "string") &&
        !Object.hasOwn(edition, key.id),
    )
    const parameter = (key: string) => (key === "packageManager" ? "pm" : "ctx." + key)
    const values = Object.fromEntries(
      contract.keys.flatMap((key) => {
        const fixed = edition[key.id]
        return fixed !== undefined && key.values?.includes(fixed) ? [[key.id, fixed]] : []
      }),
    )
    const url = new URL(location.href)
    for (const key of urlKeys) {
      const value = url.searchParams.get(parameter(key.id))
      if (value !== null && key.values!.includes(value)) values[key.id] = value
    }
    const session = createContextBridge(contract, {
      signal: lifetime.signal,
      values,
      storage: browserContextStorage,
    })
    const persisted = Object.fromEntries(
      urlKeys.flatMap((key) =>
        key.persistence === "local" || key.persistence === "session"
          ? [[key.id, browserContextStorage[key.persistence].read(key.id)]]
          : [],
      ),
    )
    let fromLocation = false
    const syncLocation = () => {
      const current = new URL(location.href)
      fromLocation = true
      try {
        session.root.batch(() => {
          for (const key of urlKeys) {
            const value = current.searchParams.get(parameter(key.id))
            const fallback = persisted[key.id]
            const choice =
              value !== null && key.values!.includes(value)
                ? value
                : fallback !== undefined && key.values!.includes(fallback)
                  ? fallback
                  : key.default
            if (choice !== session.root.get(key.id)) session.root.set(key.id, choice)
          }
        })
      } finally {
        fromLocation = false
      }
    }
    window.addEventListener("popstate", syncLocation, { signal: lifetime.signal })
    for (const key of urlKeys)
      session.root.subscribe(key.id, (value) => {
        if (fromLocation || typeof value !== "string") return
        const current = new URL(location.href)
        if (current.searchParams.get(parameter(key.id)) === value) return
        current.searchParams.set(parameter(key.id), value)
        history.replaceState(history.state, "", current)
      })
    setSurface(session)
    return () => lifetime.abort()
  }, [contract, edition])
  return createElement(Surface, { value: surface }, children)
}

export function useIslandContext() {
  return useContext(Surface)?.bridge
}

export function useVariantContext(
  variants: readonly { context: Context }[],
  initial?: Context,
  scope?: ContentScope,
) {
  const bridge = useIslandContext()
  const [observed, setObserved] = useState<Context>()
  const keys = useMemo(
    () => [...new Set(variants.flatMap((variant) => Object.keys(variant.context)))],
    [variants],
  )
  useEffect(() => bridge?.observeSelectors?.(keys, setObserved), [bridge, keys])
  return { ...initial, ...observed, ...scope?.values }
}

export function useBoundContext(name: string | undefined, scope?: ContentScope) {
  const bridge = useIslandContext()
  const [context, setContext] = useState<ContextController>()
  useEffect(() => {
    const lifetime = new AbortController()
    setContext(name ? bridge?.(name, scope, lifetime.signal) : undefined)
    return () => lifetime.abort()
  }, [bridge, name, scope])
  return context
}

export function BoundCase({
  attributes,
  when,
  grant,
  scope,
  children,
}: {
  attributes: Record<string, unknown>
  when: Record<string, string>
  grant: string
  scope?: ContentScope
  children: ReactNode
}) {
  const context = useBoundContext(grant, scope)
  const [active, setActive] = useState(!attributes.hidden)
  useEffect(
    () =>
      context?.observe(
        (read) => Object.entries(when).every(([key, value]) => read.get(key) === value),
        setActive,
      ),
    [context, when],
  )
  return createElement("div", { ...attributes, hidden: !active }, children)
}
