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
  resources?: import("./island-preload.js").IslandResource
  /** Scoped styles need a connected host while their fallback remains readable. */
  connectedHost?: true
  /** Registered trusted adapter identity, paired with real server markup by the host. */
  hydration?: { id: string; revision?: string; load(): Promise<IslandMountFunction> }
}

export function defineIslandAdapter<T>(adapter: IslandAdapter<T>): IslandAdapter<T> {
  return adapter
}

export function createIslandLoader<T>(
  adapter: IslandAdapter<T>,
  load: () => Promise<T>,
  options?: { revision?: string; resources?: IslandLoader["resources"] },
): IslandLoader {
  const entry = (method: IslandAdapter<T>["mount"]) => async () => {
    const module = await load()
    return (input: IslandMount) => method({ ...input, module })
  }
  return Object.assign(
    entry(adapter.mount),
    options?.resources && { resources: options.resources },
    adapter.hydrate
      ? { hydration: { id: adapter.id, revision: options?.revision, load: entry(adapter.hydrate) } }
      : {},
  )
}

/** Wrap a framework component and its DOM runtime in the common activation and binding contract. */
export interface ComponentIslandRuntime {
  mount(
    component: unknown,
    props: Record<string, unknown>,
    children: Node[],
    host: HTMLElement,
    inline: boolean,
  ): (() => void) & { update(props: Record<string, unknown>): void }
}

export function createComponentIslandLoader(
  name: string,
  loadComponent: () => Promise<unknown>,
  loadRuntime: () => Promise<ComponentIslandRuntime>,
): IslandLoader {
  return async () => {
    const [component, runtime] = await Promise.all([loadComponent(), loadRuntime()])
    if (!component) throw new Error("The declared component export is missing: " + name)
    return ({ host, props, children, inline, context, bindings }) => {
      const bound: Record<string, unknown> = context ? { docsContext: context } : {}
      const bindingsForComponent = Object.entries(bindings ?? {})
      for (const [prop, binding] of bindingsForComponent) {
        if (!context && !binding.writable) continue
        if (!context) throw new Error("Missing context grant for " + name)
        bound[prop] = context.get(binding.key)
        if (binding.writable) {
          const onChange = "on" + prop.charAt(0).toUpperCase() + prop.slice(1) + "Change"
          bound[onChange] = (value: import("@docs-sdk-dev/reader/content-schema").JsonValue) =>
            context.set(binding.key, value)
        }
      }
      let inputs: Record<string, unknown> = { ...props, ...bound }
      const dispose = runtime.mount(component, inputs, [...children], host, inline)
      const listeners: (() => void)[] = []
      function close() {
        for (const stop of listeners) stop()
        dispose()
      }
      try {
        if (context)
          for (const [prop, binding] of bindingsForComponent)
            listeners.push(
              context.subscribe(binding.key, (value) => {
                bound[prop] = value
                inputs = { ...inputs, [prop]: value }
                dispose.update(inputs)
              }),
            )
      } catch (error) {
        close()
        throw error
      }
      return {
        dispose: close,
        update(next) {
          inputs = { ...next, ...bound }
          dispose.update(inputs)
        },
      }
    }
  }
}

// This detects changed markup or props. Trust still comes from the registered adapter and its revision.
export function islandPreviewFingerprint(markup: string, rawProps: string): string {
  const value = JSON.stringify([markup, rawProps])
  let hash = 2166136261
  for (let index = 0; index < value.length; index++)
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619)
  return (hash >>> 0).toString(36)
}

export function readIslandPreview(wrapper: HTMLElement) {
  const host = wrapper.querySelector<HTMLElement>(":scope > [data-docs-ssr-markup]")
  if (!host || !host.dataset.docsSsrAdapter || !host.dataset.docsSsrRevision) return
  if (
    host.dataset.docsSsrMarkup !==
    islandPreviewFingerprint(host.innerHTML, wrapper.dataset.docsProps ?? "{}")
  )
    return
  return { host, adapter: host.dataset.docsSsrAdapter, revision: host.dataset.docsSsrRevision }
}

/** Request an explicitly manual island from a host control, including across separately bundled host modules. */
export function activateContentIsland(wrapper: HTMLElement): Promise<void> | undefined {
  let result: Promise<void> | undefined
  wrapper.dispatchEvent(
    new CustomEvent("docs-activate-island", {
      detail: {
        respondWith(promise: Promise<void>) {
          result = promise
        },
      },
    }),
  )
  return result
}
