import { createComponent } from "solid-js"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import type { ComponentValue, IslandActivation } from "@docs-sdk-dev/core"

export interface IslandMount {
  context?: import("@docs-sdk-dev/core/context").ContextController
  bindings?: Readonly<Record<string, {key: string; writable: boolean}>>
  signal: AbortSignal
  host: HTMLElement
  props: Record<string, ComponentValue>
  children: readonly Node[]
  inline: boolean
}
export type IslandLoader = () => Promise<(input: IslandMount) => () => void>

const claimed = new WeakSet<HTMLElement>()

/** Activate only explicitly registered modules in one host surface. Aborting the lifetime disposes mounted islands. */
export function mountContentIslands(root: ParentNode, registry: Readonly<Record<string, IslandLoader>>, options: {
  signal: AbortSignal
  context?(name: string): import("@docs-sdk-dev/core/context").ContextController | undefined
  activateLabel?(name: string): string
  agentConfirmation?(name: string): string
  onError?(error: unknown, name: string): void
}) {
  const { signal } = options
  if (signal.aborted) return
  const visible = new Map<Element, () => void>()
  const observer = typeof IntersectionObserver === "function" ? new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      observer!.unobserve(entry.target)
      visible.get(entry.target)?.()
      visible.delete(entry.target)
    }
  }, { rootMargin: "200px" }) : undefined
  signal.addEventListener("abort", () => { observer?.disconnect(); visible.clear() }, { once: true })
  for (const wrapper of root.querySelectorAll<HTMLElement>("[data-docs-island]")) {
    const name = wrapper.dataset.docsComponent ?? ""
    if (!Object.hasOwn(registry, name) || wrapper.hasAttribute("data-docs-mounted")) continue
    const policy = (wrapper.dataset.docsActivation ?? "visible") as IslandActivation
    if (policy === "static" || claimed.has(wrapper)) continue
    claimed.add(wrapper)
    signal.addEventListener("abort", () => claimed.delete(wrapper), { once: true })
    const fallback = Array.from(wrapper.childNodes)
    let pending: Promise<void> | undefined
    async function start(trigger?: HTMLElement) {
      const inline = wrapper.tagName === "SPAN"
      try {
        const props = JSON.parse(wrapper.dataset.docsProps ?? "{}")
        const bindings: IslandMount["bindings"] = wrapper.dataset.docsBindings ? JSON.parse(wrapper.dataset.docsBindings) : undefined
        const mount = await registry[name]!()
        if (signal.aborted || !root.contains(wrapper)) return
        const doc = wrapper.ownerDocument
        const host = doc.createElement(inline ? "span" : "div")
        host.dataset.docsComponentRoot = ""
        if (options.agentConfirmation) host.dataset.agentConfirm = options.agentConfirmation(name)
        const slot = wrapper.querySelector(":scope > [data-docs-children]")
        const children = Array.from(slot?.childNodes ?? [])
        const dispose = mount({ host, props, children, inline, signal, bindings, context: options.context?.(name) })
        if (signal.aborted) { dispose(); return }
        const returnFocus = trigger !== undefined && doc.activeElement === trigger
        signal.addEventListener("abort", () => {
          dispose()
          slot?.replaceChildren(...children)
          wrapper.replaceChildren(...fallback)
          delete wrapper.dataset.docsMounted
        }, { once: true })
        wrapper.replaceChildren(host)
        wrapper.dataset.docsMounted = ""
        if (returnFocus) {
          const target = host.querySelector<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select,textarea,[tabindex="0"]')
          if (target) target.focus()
          else { host.tabIndex = -1; host.focus() }
        }
      } catch (error) {
        if (!signal.aborted) options.onError?.(error, name)
      }
    }
    function activate(trigger?: HTMLElement) {
      if (!wrapper.hasAttribute("data-docs-mounted"))
        pending ??= start(trigger).finally(() => { pending = undefined })
      return pending
    }
    if (policy === "interaction") {
      const control = wrapper.ownerDocument.createElement("span")
      wrapper.append(control)
      const dispose = render(() => createComponent(Button, {
        children: options.activateLabel?.(name) ?? `Open ${name}`,
        onClick: event => activate(event.currentTarget),
      }), control)
      signal.addEventListener("abort", () => { dispose(); control.remove() }, { once: true })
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
}
