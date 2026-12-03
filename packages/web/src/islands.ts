import type { IslandActivation } from "@docs-sdk-dev/core"

export * from "./island-adapter.js"
import type {
  IslandLoader,
  IslandMount,
  IslandMountFunction,
  IslandInstance,
} from "./island-adapter.js"

const claimed = new WeakSet<HTMLElement>()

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

/** Activate only explicitly registered modules in one host surface. Aborting the lifetime disposes mounted islands. */
export interface IslandOptions {
  signal: AbortSignal
  context?(name: string): import("@docs-sdk-dev/core/context").ContextController | undefined
  /** The host opts into hydration only for a matching framework and publication revision. */
  hydration?(
    wrapper: HTMLElement,
    name: string,
  ): { host: HTMLElement; adapter: string; revision?: string } | undefined
  shadow?(name: string): boolean
  prefetchOnHover?(name: string): boolean
  portalRoot?(wrapper: HTMLElement): Element | ShadowRoot
  activateLabel?(name: string): string
  agentConfirmation?(name: string): string
  onError?(error: unknown, name: string): void
}

export type IslandTrigger = (
  control: HTMLElement,
  label: string,
  activate: (trigger: HTMLElement) => void,
) => () => void

export function mountContentIslands(
  root: ParentNode,
  registry: Readonly<Record<string, IslandLoader>>,
  options: IslandOptions,
  renderTrigger: IslandTrigger,
) {
  const { signal } = options
  const activators = new Map<HTMLElement, () => Promise<void> | undefined>()
  const instances = new Map<HTMLElement, IslandInstance>()
  const controls = {
    activate: (wrapper: HTMLElement) => activators.get(wrapper)?.(),
    update(wrapper: HTMLElement, props: IslandMount["props"]) {
      const instance = instances.get(wrapper)
      if (!instance?.update) return false
      instance.update(props)
      return true
    },
  }
  if (signal.aborted) return controls
  const visible = new Map<Element, () => void>()
  const observer =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries)
              if (entry.isIntersecting) {
                observer!.unobserve(entry.target)
                visible.get(entry.target)?.()
                visible.delete(entry.target)
              }
          },
          { rootMargin: "200px" },
        )
      : undefined
  signal.addEventListener(
    "abort",
    () => {
      observer?.disconnect()
      visible.clear()
      activators.clear()
      instances.clear()
    },
    { once: true },
  )
  for (const wrapper of root.querySelectorAll<HTMLElement>("[data-docs-island]")) {
    const name = wrapper.dataset.docsComponent ?? ""
    if (!Object.hasOwn(registry, name) || wrapper.hasAttribute("data-docs-mounted")) continue
    const policy = (wrapper.dataset.docsActivation ?? "visible") as IslandActivation
    if (policy === "static" || policy === "never" || claimed.has(wrapper)) continue
    claimed.add(wrapper)
    signal.addEventListener("abort", () => claimed.delete(wrapper), { once: true })
    const fallback = Array.from(wrapper.childNodes)
    let pending: Promise<void> | undefined
    const entry = registry[name]!
    const ssr = options.hydration?.(wrapper, name)
    const hydration =
      ssr?.revision &&
      entry.hydration &&
      ssr.revision === entry.hydration.revision &&
      ssr.adapter === entry.hydration.id &&
      ssr.host.parentNode === wrapper
        ? ssr
        : undefined
    // Hydration owns the original subtree. Keep its server snapshot for a failed or canceled mount.
    const serverFallback = hydration && fallback.map((node) => node.cloneNode(true))
    const restoreServer = () => {
      if (serverFallback)
        wrapper.replaceChildren(...serverFallback.map((node) => node.cloneNode(true)))
    }
    const load = hydration ? entry.hydration!.load : entry
    let module: Promise<IslandMountFunction> | undefined
    function prefetch() {
      return (module ??= load().catch((error) => {
        module = undefined
        throw error
      }))
    }
    if (options.prefetchOnHover?.(name))
      wrapper.addEventListener(
        "pointerenter",
        () => {
          void prefetch().catch(() => {})
        },
        { signal },
      )

    async function start(trigger?: HTMLElement) {
      const inline = wrapper.tagName === "SPAN"
      try {
        const props = JSON.parse(wrapper.dataset.docsProps ?? "{}")
        const bindings: IslandMount["bindings"] = wrapper.dataset.docsBindings
          ? JSON.parse(wrapper.dataset.docsBindings)
          : undefined
        const mount = await prefetch()
        if (signal.aborted || !root.contains(wrapper)) return
        const doc = wrapper.ownerDocument
        const container = hydration?.host ?? doc.createElement(inline ? "span" : "div")
        const shadow =
          !hydration && options.shadow?.(name)
            ? container.attachShadow({ mode: "open" })
            : undefined
        const host = shadow ? doc.createElement(inline ? "span" : "div") : container
        shadow?.append(host)
        host.dataset.docsComponentRoot = ""
        if (options.agentConfirmation) host.dataset.agentConfirm = options.agentConfirmation(name)
        const slot = wrapper.querySelector(":scope > [data-docs-children]")
        const children = Array.from(slot?.childNodes ?? [])
        const mounted = await mount({
          host,
          props,
          children,
          inline,
          signal,
          bindings,
          portalRoot: options.portalRoot?.(wrapper) ?? shadow,
          context: options.context?.(name),
        })
        const instance = typeof mounted === "function" ? { dispose: mounted } : mounted
        if (signal.aborted || !root.contains(wrapper)) {
          instance.dispose()
          restoreServer()
          return
        }
        instances.set(wrapper, instance)
        const returnFocus = trigger !== undefined && doc.activeElement === trigger
        signal.addEventListener(
          "abort",
          () => {
            instance.dispose()
            slot?.replaceChildren(...children)
            if (hydration) restoreServer()
            else wrapper.replaceChildren(...fallback)
            delete wrapper.dataset.docsMounted
          },
          { once: true },
        )
        if (!hydration) wrapper.replaceChildren(container)
        wrapper.dataset.docsMounted = ""
        if (returnFocus) {
          const target = host.querySelector<HTMLElement>(
            'button:not([disabled]),a[href],input:not([disabled]),select,textarea,[tabindex="0"]',
          )
          if (target) target.focus()
          else {
            host.tabIndex = -1
            host.focus()
          }
        }
      } catch (error) {
        restoreServer()
        if (!signal.aborted) options.onError?.(error, name)
      }
    }
    function activate(trigger?: HTMLElement) {
      if (!wrapper.hasAttribute("data-docs-mounted"))
        pending ??= start(trigger).finally(() => {
          pending = undefined
        })
      return pending
    }
    activators.set(wrapper, activate)
    if (policy === "manual") {
      wrapper.addEventListener(
        "docs-activate-island",
        (event) => (event as CustomEvent).detail?.respondWith?.(activate()),
        { signal },
      )
      continue
    }
    if (policy === "interaction") {
      const control = wrapper.ownerDocument.createElement("span")
      wrapper.append(control)
      const dispose = renderTrigger(
        control,
        options.activateLabel?.(name) ?? `Open ${name}`,
        (trigger) => {
          void activate(trigger)
        },
      )
      signal.addEventListener(
        "abort",
        () => {
          dispose()
          control.remove()
        },
        { once: true },
      )
    } else if (policy === "idle") {
      const win = wrapper.ownerDocument.defaultView!
      if (typeof win.requestIdleCallback === "function") {
        const id = win.requestIdleCallback(() => void activate(), { timeout: 1500 })
        signal.addEventListener("abort", () => win.cancelIdleCallback(id), { once: true })
      } else {
        const id = win.setTimeout(() => void activate(), 0)
        signal.addEventListener("abort", () => win.clearTimeout(id), { once: true })
      }
    } else if (policy === "visible" && observer) {
      visible.set(wrapper, () => void activate())
      observer.observe(wrapper)
    } else void activate()
  }
  return controls
}
