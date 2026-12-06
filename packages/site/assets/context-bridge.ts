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
  const axes = page?.state.definitions ?? []
  const bindings = contextDimensionBindings(contract, axes)
  const axisNames = Object.fromEntries(
    axes.map((axis) => [axis.contextKey ?? axis.name, axis.name]),
  )
  scoped?.lock(
    Object.fromEntries(
      contract.keys.flatMap((key) =>
        contract.locked?.includes(key.id) && typeof key.default === "string"
          ? [[axisNames[key.id] ?? key.id, key.default]]
          : [],
      ),
    ),
    signal,
  )
  const urlKeys = Object.keys(bindings).filter((key) =>
    axes.some((axis) => axis.id === contract.dimensionBindings?.[key] && axis.url !== false),
  )
  const persistence = await sitePersistence()
  if (signal.aborted) return
  const urlContract = {
    ...contract,
    keys: contract.keys.map((key) => ({
      ...key,
      // A route reuses the reading session's project slots.
      scope: key.scope ?? ("project" as const),
      url: key.url ?? false,
    })),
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
    validateSelection(name, value, read, scope) {
      if (!scoped || !Object.hasOwn(bindings, name)) return
      const target = scope?.document?.dimensions ? scope.document : identity
      const requested = Object.fromEntries(
        Object.keys(bindings).flatMap((id) => {
          const choice = read(id)
          return typeof choice === "string" ? [[axisNames[id] ?? id, choice]] : []
        }),
      )
      scoped.validateChoice(
        axisNames[name] ?? name,
        typeof value === "string" ? value : undefined,
        requested,
        target,
      )
    },
    onSelect(name, value) {
      if (scoped && Object.hasOwn(bindings, name)) {
        scoped.applyChoice(axisNames[name] ?? name, typeof value === "string" ? value : undefined)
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
      if (
        document.querySelector("[data-docs-scope]") &&
        !document.querySelector("[data-docs-island]")
      )
        void import("@docs-sdk-dev/web/islands").then(({ mountDocumentValues }) =>
          mountDocumentValues(document, signal, session.bridge.contentValues),
        )
      void persistence.restore()
    },
  }
}
