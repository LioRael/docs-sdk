import type { ComponentValue } from "@docs-sdk-dev/core"
import type { ContextController } from "@docs-sdk-dev/core/context"

export interface IslandMount {
  context?: ContextController
  bindings?: Readonly<Record<string, {key: string; writable: boolean}>>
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
  mount(input: IslandMount & {module: Module}): IslandInstance | Promise<IslandInstance>
  hydrate?(input: IslandMount & {module: Module}): IslandInstance | Promise<IslandInstance>
}
type Mounted = IslandInstance | (() => void)
export type IslandMountFunction = (input: IslandMount) => Mounted | Promise<Mounted>
export type IslandLoader = (() => Promise<IslandMountFunction>) & {
  resources?: import("./island-preload.js").IslandResource
  /** Scoped styles need a connected host while their fallback remains readable. */
  connectedHost?: true
  /** Registered trusted adapter identity, paired with real server markup by the host. */
  hydration?: { id: string; revision?: string; load(): Promise<IslandMountFunction> }
}

export function defineIslandAdapter<T>(adapter: IslandAdapter<T>): IslandAdapter<T> { return adapter }

export function createIslandLoader<T>(adapter: IslandAdapter<T>, load: () => Promise<T>, options?: { revision?: string; resources?: IslandLoader["resources"] }): IslandLoader {
  const entry = (method: IslandAdapter<T>["mount"]) => async () => {
    const module = await load()
    return (input: IslandMount) => method({ ...input, module })
  }
  return Object.assign(entry(adapter.mount), options?.resources && { resources: options.resources }, adapter.hydrate ? {hydration: {id: adapter.id, revision: options?.revision, load: entry(adapter.hydrate)}} : {})
}

// This detects changed markup or props. Trust still comes from the registered adapter and its revision.
export function islandPreviewFingerprint(markup: string, rawProps: string): string {
  const value = JSON.stringify([markup, rawProps])
  let hash = 2166136261
  for (let index = 0; index < value.length; index++) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619)
  return (hash >>> 0).toString(36)
}

export function readIslandPreview(wrapper: HTMLElement) {
  const host = wrapper.querySelector<HTMLElement>(":scope > [data-docs-ssr-markup]")
  if (!host || !host.dataset.docsSsrAdapter || !host.dataset.docsSsrRevision) return
  if (host.dataset.docsSsrMarkup !== islandPreviewFingerprint(host.innerHTML, wrapper.dataset.docsProps ?? "{}")) return
  return { host, adapter: host.dataset.docsSsrAdapter, revision: host.dataset.docsSsrRevision }
}

/** Request an explicitly manual island from a host control, including across separately bundled host modules. */
export function activateContentIsland(wrapper: HTMLElement): Promise<void> | undefined {
  let result: Promise<void> | undefined
  wrapper.dispatchEvent(new CustomEvent("docs-activate-island", {detail: {respondWith(promise: Promise<void>) { result = promise }}}))
  return result
}
