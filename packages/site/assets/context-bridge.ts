import type { Identity } from "@docs-sdk-dev/core"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import {
  contextDimensionBindings,
  createBrowserContextBridge,
} from "@docs-sdk-dev/web/context-bridge"
import { pageContextSnapshot, sitePersistence } from "./browser-persistence.ts"
import { managerChange, scoped, setPageBridge } from "./package-manager.ts"

export type { IslandContext } from "@docs-sdk-dev/web/context-bridge"

export async function createPageBridge(signal: AbortSignal) {
  const element = document.querySelector<HTMLElement>("[data-docs-context-bridge]")
  const raw = element?.dataset.docsContextBridge
  if (!raw) return
  const contract: PublishedContext = JSON.parse(raw)
  const page = scoped?.current()
  const identity: Identity | undefined = element.dataset.docsContextIdentity
    ? JSON.parse(element.dataset.docsContextIdentity)
    : page?.identity
  const bindings = contextDimensionBindings(contract, page?.state.definitions ?? [])
  scoped?.lock(
    Object.fromEntries(
      contract.keys.flatMap((key) =>
        contract.locked?.includes(key.id) && typeof key.default === "string"
          ? [[key.id, key.default]]
          : [],
      ),
    ),
    signal,
  )
  const urlKeys = page?.state.definitions
    .filter((axis) => axis.url !== false && Object.hasOwn(bindings, axis.name))
    .map((axis) => axis.name)
  const persistence = await sitePersistence()
  if (signal.aborted) return
  const urlContract = {
    ...contract,
    // Legacy Site Context controls were local unless declared as URL choices.
    keys: contract.keys.map((key) => (key.url === undefined ? { ...key, url: false } : key)),
  }
  const session = createBrowserContextBridge(urlContract, {
    signal,
    edition: identity?.dimensions,
    identity: identity && { scope: identity.scope, document: identity },
    snapshot: pageContextSnapshot(),
    persistence,
    bindings,
    urlKeys,
    defer: true,
    onSelect(name, value) {
      if (scoped && Object.hasOwn(bindings, name)) {
        scoped.applyChoice(name, typeof value === "string" ? value : undefined)
        return false
      }
      queueMicrotask(() => {
        if (!signal.aborted) window.dispatchEvent(new Event(managerChange))
      })
    },
  })
  setPageBridge(session.root, contract, signal)
  for (const { id } of contract.keys)
    session.root.subscribe(id, () => window.dispatchEvent(new Event(managerChange)))
  let href = location.href
  window.addEventListener(
    managerChange,
    () => {
      if (href === location.href) return
      href = location.href
      queueMicrotask(session.sync)
    },
    { signal },
  )
  return {
    bridge: session.bridge,
    activate() {
      session.activate()
      void persistence.restore()
    },
  }
}
