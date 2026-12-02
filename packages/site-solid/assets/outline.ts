import { createScrollSpyBehavior } from "@docs-sdk-dev/solid/scroll-spy"

export function mount(signal: AbortSignal) {
  createScrollSpyBehavior({ surface: document, signal,
    links: () => [...document.querySelectorAll<HTMLAnchorElement>("[data-docs-toc] a[href^='#']")],
    target: anchor => document.getElementById(anchor) })
  document.querySelector(".outline .back-to-top")?.addEventListener("click", event => {
    if (!(event instanceof MouseEvent) || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })
  }, { signal })
}
