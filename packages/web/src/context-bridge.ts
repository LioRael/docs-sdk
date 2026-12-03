import type { ContentScope } from "@docs-sdk-dev/core"
import {
  createContextStore,
  type ContextController,
  type ContextStorage,
  type PublishedContext,
} from "@docs-sdk-dev/core/context"

export interface IslandContext {
  (name: string, placement?: ContentScope, lifetime?: AbortSignal): ContextController | undefined
  observeSelectors?(
    ids: readonly string[],
    publish: (values: Record<string, string>) => void,
  ): () => void
}

type StoreOptions = NonNullable<Parameters<typeof createContextStore>[1]>

function contextStorage(provider: () => Storage): ContextStorage {
  return {
    read(id) {
      try {
        const item = provider().getItem("docs-context:" + id)
        return item === null ? undefined : JSON.parse(item)
      } catch {
        return undefined
      }
    },
    write(id, value) {
      try {
        if (value === undefined) provider().removeItem("docs-context:" + id)
        else provider().setItem("docs-context:" + id, JSON.stringify(value))
      } catch {
        /* Host may prohibit storage. */
      }
    },
  }
}

export const browserContextStorage = {
  local: contextStorage(() => localStorage),
  session: contextStorage(() => sessionStorage),
}

export function createContextBridge(
  contract: PublishedContext,
  options: StoreOptions & { signal: AbortSignal },
) {
  const locked = new Set(contract.locked)
  const root = createContextStore(
    contract.keys,
    locked.size
      ? {
          ...options,
          values: Object.fromEntries(
            Object.entries(options.values ?? {}).filter(([id]) => !locked.has(id)),
          ),
        }
      : options,
  )
  const keys = new Set(contract.keys.map((key) => key.id))
  if (options.signal.aborted) root.dispose()
  else options.signal.addEventListener("abort", () => root.dispose(), { once: true })
  const bridge: IslandContext = (name, placement, lifetime) => {
    if (options.signal.aborted || lifetime?.aborted || !Object.hasOwn(contract.grants, name)) return
    const grant = contract.grants[name]!
    const scope = grant.scope ? root.scope(grant.scope) : root
    const scopedPlacement =
      placement && locked.size
        ? {
            ...placement,
            values: Object.fromEntries(
              Object.entries(placement.values ?? {}).filter(([id]) => !locked.has(id)),
            ),
          }
        : placement
    const effective = scopedPlacement ? scope.scope(scopedPlacement) : scope
    const owner = scope === root ? effective : scope
    if (owner !== root) lifetime?.addEventListener("abort", () => owner.dispose(), { once: true })
    return effective.bridge(grant)
  }
  bridge.observeSelectors = (ids, publish) =>
    root.observe((context) => {
      const values: Record<string, string> = {}
      for (const id of ids) {
        if (!keys.has(id)) continue
        const value = context.get(id)
        if (typeof value === "string") values[id] = value
      }
      return values
    }, publish)
  return { root, bridge }
}

export function contextParameter(key: string) {
  return key === "packageManager" ? "pm" : "ctx." + key
}

export function contextChoice(
  context: ContextController,
  key: string,
): import("./choices.js").ChoiceSource {
  return {
    current() {
      const value = context.get(key)
      return typeof value === "string" ? value : undefined
    },
    available: (value) => context.options(key)?.includes(value) ?? false,
    select: (value) => context.set(key, value),
    subscribe: (listener) => context.subscribe(key, listener),
  }
}

export function observeBoundCase(
  context: ContextController,
  when: Readonly<Record<string, string>>,
  publish: (active: boolean) => void,
) {
  const entries = Object.entries(when)
  return context.observe(
    (read) => entries.every(([key, value]) => read.get(key) === value),
    publish,
  )
}

export function variantContextKeys(variants: readonly { context: Record<string, string> }[]) {
  return [...new Set(variants.flatMap((variant) => Object.keys(variant.context)))]
}
