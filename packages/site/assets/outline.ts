import {
  createAnchorNavigationBehavior,
  isPrimaryNavigation,
} from "@docs-sdk-dev/web/anchor-navigation"
import { createScrollSpyBehavior } from "@docs-sdk-dev/web/scroll-spy"

export function mount(signal: AbortSignal) {
  createScrollSpyBehavior({
    surface: document,
    signal,
    links: () => [...document.querySelectorAll<HTMLAnchorElement>("[data-docs-toc] a[href^='#']")],
  })
  const anchors = createAnchorNavigationBehavior({
    surface: document,
    target: () => document.documentElement,
  })
  document.querySelector(".outline .back-to-top")?.addEventListener(
    "click",
    (event) => {
      if (event.defaultPrevented || !isPrimaryNavigation(event)) return
      event.preventDefault()
      anchors.open("", { smooth: true })
    },
    { signal },
  )
}
