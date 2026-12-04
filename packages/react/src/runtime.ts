"use client"

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import type { Identity } from "@docs-sdk-dev/core"
import type { ContextController } from "@docs-sdk-dev/core/context"
import { resolveDocument, type DocsRuntime } from "@docs-sdk-dev/web/runtime"

const RuntimeContext = createContext<DocsRuntime | null>(null)

export function DocsProvider({ runtime, children }: { runtime: DocsRuntime; children: ReactNode }) {
  return createElement(RuntimeContext, { value: runtime }, children)
}

export function useDocsRuntime() {
  const runtime = useContext(RuntimeContext)
  if (!runtime) throw new Error("Wrap this component in DocsProvider.")
  return runtime
}

export function useDocument(identity: Identity | string) {
  const runtime = useDocsRuntime()
  return useMemo(() => resolveDocument(runtime, identity), [runtime, identity])
}

export function useDocsSearch() {
  return useDocsRuntime().search
}

export function useContextValue(
  context: ContextController,
  key: string,
  serverValue: ReturnType<ContextController["get"]>,
) {
  const subscribe = useCallback(
    (change: () => void) => context.subscribe(key, change),
    [context, key],
  )
  const snapshot = useCallback(() => context.get(key), [context, key])
  const serverSnapshot = useCallback(() => serverValue, [serverValue])
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot)
}
