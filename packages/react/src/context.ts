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
import {
  browserContextStorage,
  contextParameter,
  createContextBridge,
  observeBoundCase,
  variantContextKeys,
} from "@docs-sdk-dev/web/context-bridge"

const Surface = createContext<ReturnType<typeof createContextBridge> | null | undefined>(undefined)

export function ContextSurface({
  contract,
  edition,
  children,
}: {
  contract: PublishedContext
  edition: Record<string, string>
  children: ReactNode
}) {
  const [surface, setSurface] = useState<{
    contract: PublishedContext
    edition: typeof edition
    session: ReturnType<typeof createContextBridge>
  }>()
  useEffect(() => {
    const lifetime = new AbortController()
    const urlKeys = contract.keys.filter(
      (key) =>
        key.writable !== false &&
        key.url !== false &&
        key.values?.every((value) => typeof value === "string") &&
        !Object.hasOwn(edition, key.id),
    )
    const values = Object.fromEntries(
      contract.keys.flatMap((key) => {
        const fixed = edition[key.id]
        return fixed !== undefined && key.values?.includes(fixed) ? [[key.id, fixed]] : []
      }),
    )
    const url = new URL(location.href)
    for (const key of urlKeys) {
      const value = url.searchParams.get(contextParameter(key.id))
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
            const value = current.searchParams.get(contextParameter(key.id))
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
        if (current.searchParams.get(contextParameter(key.id)) === value) return
        current.searchParams.set(contextParameter(key.id), value)
        history.replaceState(history.state, "", current)
      })
    setSurface({ contract, edition, session })
    return () => lifetime.abort()
  }, [contract, edition])
  return createElement(
    Surface,
    {
      value: surface?.contract === contract && surface.edition === edition ? surface.session : null,
    },
    children,
  )
}

export function useIslandContext() {
  return useContext(Surface)?.bridge
}

export function useVariantSelection(
  variants: readonly { context: Context }[],
  initial?: Context,
  scope?: ContentScope,
) {
  const surface = useContext(Surface)
  const bridge = surface?.bridge
  const keys = useMemo(() => variantContextKeys(variants), [variants])
  const [observed, setObserved] = useState<{
    bridge: typeof bridge
    keys: typeof keys
    values: Context
  }>()
  useEffect(
    () => bridge?.observeSelectors?.(keys, (values) => setObserved({ bridge, keys, values })),
    [bridge, keys],
  )
  const values =
    observed?.bridge === bridge && observed?.keys === keys ? observed.values : undefined
  return {
    context: { ...initial, ...values, ...scope?.values },
    ready: surface === undefined || values !== undefined || !keys.length,
  }
}

export function useVariantContext(
  variants: readonly { context: Context }[],
  initial?: Context,
  scope?: ContentScope,
) {
  return useVariantSelection(variants, initial, scope).context
}

export function useBoundContext(name: string | undefined, scope?: ContentScope) {
  const bridge = useIslandContext()
  const [active, setActive] = useState<{
    bridge: typeof bridge
    name: string
    scope?: ContentScope
    context: ContextController
  }>()
  useEffect(() => {
    if (!bridge || !name) return
    const lifetime = new AbortController()
    const context = bridge(name, scope, lifetime.signal)
    setActive(context ? { bridge, name, scope, context } : undefined)
    return () => lifetime.abort()
  }, [bridge, name, scope])
  return active?.bridge === bridge && active?.name === name && active?.scope === scope
    ? active?.context
    : undefined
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
  useEffect(() => context && observeBoundCase(context, when, setActive), [context, when])
  return createElement("div", { ...attributes, hidden: !active }, children)
}
