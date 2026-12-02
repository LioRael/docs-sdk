import { createContextStore, type ContextController, type PublishedContext } from "@docs-sdk-dev/core/context"
import { scoped, pageContext, selectChoice, supportedChoice, watchPackageManager } from "./package-manager.ts"

export interface IslandContext {
  (name: string, placement?: import("@docs-sdk-dev/core").ContentScope, lifetime?: AbortSignal): ContextController | undefined
  observeSelectors?(ids: readonly string[], publish: (values: Record<string,string>) => void): () => void
}

export function createPageBridge(signal: AbortSignal): IslandContext {
  const raw = document.querySelector<HTMLElement>("[data-docs-context-bridge]")?.dataset.docsContextBridge
  if (!raw) return () => undefined
  const contract: PublishedContext = JSON.parse(raw)
  const keys = new Set(contract.keys.map(key => key.id))
  const urlKeys = new Set(contract.keys.filter(key => key.url !== false).map(key => key.id))
  for (const axis of scoped?.current()?.state.definitions ?? []) if (keys.has(axis.name)) urlKeys.add(axis.name)
  function preferences() { return Object.fromEntries(Object.entries(pageContext()).filter(([id]) => urlKeys.has(id))) }
  const storage = (provider: () => Storage) => ({
    read(id: string) {
      try { const item = provider().getItem("docs-context:" + id); return item === null ? undefined : JSON.parse(item) } catch { return undefined }
    },
    write(id: string, value: unknown) {
      try { if (value === undefined) provider().removeItem("docs-context:" + id); else provider().setItem("docs-context:" + id, JSON.stringify(value)) } catch { /* Host may prohibit storage. */ }
    },
  })
  const root = createContextStore(contract.keys, { values: preferences(), storage: { local: storage(() => localStorage), session: storage(() => sessionStorage) } })
  signal.addEventListener("abort", () => root.dispose(), { once: true })
  watchPackageManager(() => {
    const changed = Object.entries(preferences()).filter(([id, value]) => !Object.is(root.get(id), value))
    if (changed.length) root.batch(() => { for (const [id, value] of changed) root.set(id, value) })
  }, signal)
  for (const id of urlKeys) root.subscribe(id, value => {
    if (typeof value === "string" && pageContext()[id] !== value && supportedChoice(id, value)) selectChoice(id, value)
  })
  const bridge: IslandContext = (name, placement, lifetime) => {
    if (!Object.hasOwn(contract.grants, name)) return
    const grant = contract.grants[name]!
    const scope = grant.scope ? root.scope(grant.scope) : root
    const effective = placement ? scope.scope(placement) : scope
    const owner = scope === root ? effective : scope
    if (owner !== root && lifetime) lifetime.addEventListener("abort", () => owner.dispose(), {once:true})
    return effective.bridge(grant)
  }
  bridge.observeSelectors = (ids, publish) => root.observe(context => {
    const values: Record<string,string> = {}
    for (const id of ids) {
      if (!keys.has(id)) continue
      const value = context.get(id)
      if (typeof value === "string") values[id] = value
    }
    return values
  }, publish)
  return bridge
}
