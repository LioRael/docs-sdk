"use client"

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react"
import type { Identity } from "@docs-sdk-dev/core"
import type { ContextController } from "@docs-sdk-dev/core/context"
import { resolveDocument, type DocsRuntime } from "@docs-sdk-dev/web/runtime"

export const DocsProvider = createContext<DocsRuntime | null>(null)

export function useDocsRuntime() {
  const runtime = useContext(DocsProvider)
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
