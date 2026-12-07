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
import type { ContentScope, Context, Identity } from "@docs-sdk-dev/core"
import {
  createPersistenceRuntime,
  type ContextController,
  type ContextScopeIdentity,
  type PublishedContext,
} from "@docs-sdk-dev/core/context"
import {
  createBrowserContextBridge,
  createContextBridge,
  observeBoundCase,
  variantContextKeys,
  type ContextSnapshot,
} from "@docs-sdk-dev/web/context-bridge"
import { createBrowserPersistence } from "@docs-sdk-dev/web/persistence"

type SurfaceSession = ReturnType<typeof createContextBridge> & {
  contract: PublishedContext
  persistence?: ReturnType<typeof createBrowserPersistence>
  requested?(): Record<string, unknown>
  sync?(): void
}
const Surface = createContext<SurfaceSession | null | undefined>(undefined)
export function useContextSurface() {
  return useContext(Surface)
}

type ContextBindings = Parameters<typeof createContextBridge>[1]["bindings"]
type BrowserPersistence = Parameters<typeof createBrowserPersistence>[0]

type PersistenceRegistration = Pick<BrowserPersistence, "adapters" | "migrations" | "onError">
const ClientPersistence = createContext<PersistenceRegistration | undefined>(undefined)

export function PersistenceProvider({
  adapters,
  migrations,
  onError,
  children,
}: PersistenceRegistration & { children: ReactNode }) {
  const registry = useMemo(
    () => ({ adapters, migrations, onError }),
    [adapters, migrations, onError],
  )
  return createElement(ClientPersistence, { value: registry }, children)
}

export interface ContextSurfaceProps {
  contract: PublishedContext
  edition: Record<string, string>
  identity?: Identity
  snapshot?: ContextSnapshot
  bindings?: ContextBindings
  urlKeys?: readonly string[]
  urlSync?: boolean
  persistence?: Partial<Omit<BrowserPersistence, "initial" | "defer">>
  children: ReactNode
}

export function ContextSurface({
  contract,
  edition,
  identity,
  snapshot,
  bindings,
  urlKeys,
  urlSync,
  persistence,
  children,
}: ContextSurfaceProps) {
  const registry = useContext(ClientPersistence)
  const placement = useMemo(
    () => (identity ? { scope: identity.scope, document: identity } : undefined),
    [identity],
  )
  const initial = useMemo(() => {
    if (!snapshot) return null
    const session = createContextBridge(contract, {
      signal: new AbortController().signal,
      identity: placement,
      values: snapshot.values,
      requested: snapshot.requested,
      bindings,
    })
    return { ...session, contract, requested: () => snapshot.values }
  }, [contract, snapshot, placement, bindings])
  const [active, setActive] = useState<{
    initial: typeof initial
    placement: typeof placement
    persistence: typeof persistence
    contract: PublishedContext
    edition: typeof edition
    session: SurfaceSession
  }>()
  useEffect(() => {
    const lifetime = new AbortController()
    const runtime = persistence?.projectId
      ? createBrowserPersistence({
          ...registry,
          ...persistence,
          projectId: persistence.projectId,
          initial: snapshot?.persistence,
          defer: true,
        })
      : createPersistenceRuntime({ projectId: "unconfigured", defer: true })
    const session = createBrowserContextBridge(contract, {
      signal: lifetime.signal,
      edition,
      identity: placement,
      bindings,
      snapshot,
      values: snapshot?.values,
      requested: snapshot?.requested,
      urlKeys,
      urlSync,
      persistence: runtime,
    })
    setActive({
      initial,
      placement,
      persistence,
      contract,
      edition,
      session: { ...session, contract, persistence: runtime, requested: session.request },
    })
    void runtime.restore()
    return () => {
      lifetime.abort()
      runtime.dispose()
    }
  }, [
    contract,
    edition,
    placement,
    snapshot,
    bindings,
    urlKeys,
    urlSync,
    persistence,
    initial,
    registry,
  ])
  const value =
    active?.contract === contract &&
    active.edition === edition &&
    active.initial === initial &&
    active.placement === placement &&
    active.persistence === persistence
      ? active.session
      : initial
  return createElement(Surface, { value }, children)
}

export function useIslandContext() {
  return useContext(Surface)?.bridge
}

export function useVariantSelection(
  variants: readonly { context: Context }[],
  initial?: Context,
  scope?: ContentScope,
  identity?: ContextScopeIdentity,
) {
  const surface = useContext(Surface)
  const bridge = surface?.bridge
  const keys = useMemo(() => variantContextKeys(variants), [variants])
  const [observed, setObserved] = useState<{
    bridge: typeof bridge
    keys: typeof keys
    scope: typeof scope
    identity: typeof identity
    values: Context
  }>()
  useEffect(
    () =>
      bridge?.observeSelectors?.(
        keys,
        (values) => setObserved({ bridge, keys, scope, identity, values }),
        {
          placement: scope,
          identity,
        },
      ),
    [bridge, keys, scope, identity],
  )
  const values =
    observed?.bridge === bridge &&
    observed?.keys === keys &&
    observed.scope === scope &&
    observed.identity === identity
      ? observed.values
      : undefined
  const selection =
    values ??
    (surface &&
      Object.fromEntries(
        keys.flatMap((key) => {
          if (!surface.contract.keys.some(({ id }) => id === key)) return []
          const value = surface.root.get(key)
          return typeof value === "string" ? [[key, value]] : []
        }),
      ))
  const scopedFallback = Object.fromEntries(
    Object.entries(scope?.values ?? {}).filter(([key]) => !surface?.contract.locked?.includes(key)),
  )
  return {
    context: { ...initial, ...selection, ...scopedFallback, ...values },
    ready: surface === undefined || !!selection || !keys.length,
  }
}

export function useVariantContext(
  variants: readonly { context: Context }[],
  initial?: Context,
  scope?: ContentScope,
) {
  return useVariantSelection(variants, initial, scope).context
}

export function useBoundContext(
  name: string | undefined,
  scope?: ContentScope,
  identity?: ContextScopeIdentity,
) {
  const bridge = useIslandContext()
  const [active, setActive] = useState<{
    bridge: typeof bridge
    name: string
    scope?: ContentScope
    identity?: ContextScopeIdentity
    context: ContextController
  }>()
  useEffect(() => {
    if (!bridge || !name) return
    const lifetime = new AbortController()
    const context = bridge(name, scope, lifetime.signal, identity)
    setActive(context ? { bridge, name, scope, identity, context } : undefined)
    return () => lifetime.abort()
  }, [bridge, name, scope, identity])
  return active?.bridge === bridge &&
    active?.name === name &&
    active?.scope === scope &&
    active?.identity === identity
    ? active?.context
    : undefined
}

export function BoundCase({
  attributes,
  when,
  grant,
  scope,
  identity,
  children,
}: {
  attributes: Record<string, unknown>
  when: Record<string, string>
  grant: string
  scope?: ContentScope
  identity?: ContextScopeIdentity
  children: ReactNode
}) {
  const bridge = useIslandContext()
  const context = useBoundContext(grant, scope, identity)
  const [active, setActive] = useState(() => {
    if (!bridge) return !attributes.hidden
    const lifetime = new AbortController()
    const initial = bridge(grant, scope, lifetime.signal, identity)
    try {
      return initial
        ? Object.entries(when).every(([key, value]) => initial.get(key) === value)
        : !attributes.hidden
    } finally {
      lifetime.abort()
    }
  })
  useEffect(() => context && observeBoundCase(context, when, setActive), [context, when])
  return createElement("div", { ...attributes, hidden: !active }, children)
}
