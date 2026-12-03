import type { PublishedContext } from "@docs-sdk-dev/core/context"
import {
  browserContextStorage,
  createContextBridge,
  type IslandContext,
} from "@docs-sdk-dev/web/context-bridge"
export type { IslandContext } from "@docs-sdk-dev/web/context-bridge"
import {
  scoped,
  pageContext,
  selectChoice,
  supportedChoice,
  watchPackageManager,
} from "./package-manager.ts"

export function createPageBridge(signal: AbortSignal): IslandContext {
  const raw = document.querySelector<HTMLElement>("[data-docs-context-bridge]")?.dataset
    .docsContextBridge
  if (!raw) return () => undefined
  const contract: PublishedContext = JSON.parse(raw)
  const keys = new Set(contract.keys.map((key) => key.id))
  const locked = new Set(contract.locked)
  const urlKeys = new Set(contract.keys.filter((key) => key.url !== false).map((key) => key.id))
  for (const axis of scoped?.current()?.state.definitions ?? [])
    if (keys.has(axis.name) && !locked.has(axis.name)) urlKeys.add(axis.name)
  function preferences() {
    return Object.fromEntries(Object.entries(pageContext()).filter(([id]) => urlKeys.has(id)))
  }
  const { root, bridge } = createContextBridge(contract, {
    signal,
    values: preferences(),
    storage: browserContextStorage,
  })
  watchPackageManager(() => {
    const changed = Object.entries(preferences()).filter(
      ([id, value]) => !Object.is(root.get(id), value),
    )
    if (changed.length)
      root.batch(() => {
        for (const [id, value] of changed) root.set(id, value)
      })
  }, signal)
  for (const id of urlKeys)
    root.subscribe(id, (value) => {
      if (typeof value === "string" && pageContext()[id] !== value && supportedChoice(id, value))
        selectChoice(id, value)
    })
  return bridge
}
