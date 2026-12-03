import type { ComponentValue } from "@docs-sdk-dev/core"
import type { ContextController } from "@docs-sdk-dev/core/context"

export interface IslandMount {
  context?: ContextController
  bindings?: Readonly<Record<string, { key: string; writable: boolean }>>
  signal: AbortSignal
  host: HTMLElement
  portalRoot?: Element | ShadowRoot
  props: Record<string, ComponentValue>
  children: readonly Node[]
  inline: boolean
}
export interface IslandInstance {
  update?(props: IslandMount["props"]): void
  dispose(): void
}
export interface IslandAdapter<Module> {
  id: string
  mount(input: IslandMount & { module: Module }): IslandInstance | Promise<IslandInstance>
  hydrate?(input: IslandMount & { module: Module }): IslandInstance | Promise<IslandInstance>
}
type Mounted = IslandInstance | (() => void)
export type IslandMountFunction = (input: IslandMount) => Mounted | Promise<Mounted>
export type IslandLoader = (() => Promise<IslandMountFunction>) & {
  /** Registered trusted adapter identity, paired with real server markup by the host. */
  hydration?: { id: string; revision?: string; load(): Promise<IslandMountFunction> }
}

export function defineIslandAdapter<T>(adapter: IslandAdapter<T>): IslandAdapter<T> {
  return adapter
}

export function createIslandLoader<T>(
  adapter: IslandAdapter<T>,
  load: () => Promise<T>,
  options?: { revision: string },
): IslandLoader {
  const entry = (method: IslandAdapter<T>["mount"]) => async () => {
    const module = await load()
    return (input: IslandMount) => method({ ...input, module })
  }
  return Object.assign(
    entry(adapter.mount),
    adapter.hydrate
      ? { hydration: { id: adapter.id, revision: options?.revision, load: entry(adapter.hydrate) } }
      : {},
  )
}
