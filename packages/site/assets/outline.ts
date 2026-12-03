import { createAnchorNavigationBehavior } from "@docs-sdk-dev/solid/anchor-navigation"
import { createScrollSpyBehavior } from "@docs-sdk-dev/solid/scroll-spy"

export function mount(signal: AbortSignal) {
  createScrollSpyBehavior({
    surface: document,
    signal,
    links: () => [...document.querySelectorAll<HTMLAnchorElement>("[data-docs-toc] a[href^='#']")],
    target: (anchor) => document.getElementById(anchor),
  })
  const anchors = createAnchorNavigationBehavior({
    surface: document,
    target: () => document.documentElement,
  })
  document.querySelector(".outline .back-to-top")?.addEventListener(
    "click",
    (event) => {
      if (
        !(event instanceof MouseEvent) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return
      event.preventDefault()
      anchors.open("", { smooth: true })
    },
    { signal },
  )
}
