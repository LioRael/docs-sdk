import { render } from "@solidjs/web"
import components from "virtual:docs-components"

/**
 * Mount project components in place of their Markdown projection, once each is near the viewport. The projection
 * stays as the fallback when the module fails to load, and is what readers without JavaScript see.
 */
export function mount(signal: AbortSignal) {
  const wrappers = [...document.querySelectorAll<HTMLElement>("[data-docs-island]")]
    .filter(wrapper => Object.hasOwn(components, wrapper.dataset.docsComponent ?? ""))
  if (!wrappers.length) return
  const disposers: (() => void)[] = []
  signal.addEventListener("abort", () => disposers.splice(0).forEach(dispose => dispose()), { once: true })
  async function activate(wrapper: HTMLElement) {
    const name = wrapper.dataset.docsComponent!
    let props: Record<string, unknown>
    try { props = JSON.parse(wrapper.dataset.docsProps ?? "{}") } catch { return }
    const slot = wrapper.querySelector<HTMLElement>(":scope > [data-docs-children]")
    const children = slot ? [...slot.childNodes] : []
    const island = components[name]!
    const inline = wrapper.tagName === "SPAN"
    try {
      const [{ default: Component }, runtime] = await Promise.all([island.load(), island.framework === "react" ? island.runtime() : undefined])
      if (signal.aborted) return
      // Replace the projection only once the component is ready, so the reader never sees an empty box.
      const host = document.createElement(inline ? "span" : "div")
      host.dataset.docsComponentRoot = ""
      disposers.push(runtime ? runtime.mount(Component, props, children, host, inline)
        : render(() => <Component {...props}>{children.length ? children : undefined}</Component>, host))
      wrapper.replaceChildren(host)
      wrapper.dataset.docsMounted = ""
    } catch (error) {
      console.error(`Could not load the ${name} component; showing its text.`, error)
    }
  }
  if (typeof IntersectionObserver !== "function") {
    wrappers.forEach(activate)
    return
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target)
      void activate(entry.target as HTMLElement)
    }
  }, { rootMargin: "200px" })
  wrappers.forEach(wrapper => observer.observe(wrapper))
  signal.addEventListener("abort", () => observer.disconnect(), { once: true })
}
