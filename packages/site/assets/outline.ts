import { isPrimaryNavigation } from "@docs-sdk-dev/web/anchor-navigation"
import { createScrollSpyBehavior } from "@docs-sdk-dev/web/scroll-spy"
import { moveSiteReading, siteReadingPane } from "./site-reading.ts"
import { mountOutlineDisclosure } from "./outline-disclosure.ts"
import { mountConfiguredOutlineDock } from "./outline-dock-entry.ts"
import { outlineTitle } from "./outline-title.ts"
import { outlineRange } from "virtual:docs-client-features"

export function mount(signal: AbortSignal) {
  const scrollRoot = siteReadingPane()
  const details = document.querySelector<HTMLDetailsElement>("[data-docs-compact-outline]")
  if (details) {
    const toggle = mountOutlineDisclosure(details, signal)
    if (scrollRoot && toggle)
      mountConfiguredOutlineDock(details, scrollRoot, toggle, signal, outlineTitle)
  }
  const currentLabel = details?.querySelector<HTMLElement>("[data-docs-compact-outline-label]")
  const defaultLabel = currentLabel?.textContent ?? ""
  const titleMotion = currentLabel && outlineTitle(currentLabel)
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)")
  let previousTop = scrollRoot?.scrollTop ?? 0
  let hasTitle = previousTop === 0

  let preferEnd: ((targets: readonly Element[]) => Element | undefined) | undefined
  const spy = createScrollSpyBehavior({
    surface: document,
    ...(outlineRange && { preferredTarget: (targets) => preferEnd?.(targets) }),
    scrollRoot,
    signal,
    links: () => [...document.querySelectorAll<HTMLAnchorElement>("[data-docs-toc] a[href^='#']")],
    onChange: () => {
      const top = scrollRoot?.scrollTop ?? 0
      const active = top > 1 && details?.querySelector("[aria-current=location]")
      const title =
        (active &&
          (active.querySelector("[data-docs-outline-label]") ?? active).textContent?.trim()) ||
        defaultLabel
      const animate = hasTitle && !!details?.getClientRects().length && !reducedMotion.matches
      titleMotion?.update(title, top >= previousTop ? 1 : -1, animate)
      previousTop = top
      hasTitle = true
    },
  })
  if (outlineRange && scrollRoot && document.querySelector("[data-docs-outline-range]")) {
    void outlineRange().then(({ currentAtOutlineEnd }) => {
      if (signal.aborted) return
      preferEnd = (targets) => currentAtOutlineEnd(scrollRoot, targets)
      window.addEventListener("hashchange", spy.refresh, { signal })
      spy.refresh()
    })
  }
  reducedMotion.addEventListener("change", () => titleMotion?.settle(), { signal })
  signal.addEventListener("abort", () => titleMotion?.settle(), { once: true })
  const root = document.documentElement
  const backToTop = document.querySelectorAll<HTMLAnchorElement>("[data-docs-scroll-top-action]")
  if (!backToTop.length) return
  const update = () => {
    const mode = root.hasAttribute("data-docs-islands-theme")
      ? (root.dataset.docsScrollToTop ?? "auto")
      : "on"
    const visible = mode === "on" || (mode === "auto" && (scrollRoot?.scrollTop ?? scrollY) >= 48)
    for (const link of backToTop) {
      link.dataset.docsScrollToTop = mode
      link.toggleAttribute("data-visible", visible)
      if (!visible && document.activeElement === link) scrollRoot?.focus({ preventScroll: true })
      link.inert = !visible
    }
  }
  const preferences = new MutationObserver(update)
  preferences.observe(root, {
    attributeFilter: ["data-docs-scroll-to-top", "data-docs-islands-theme"],
  })
  signal.addEventListener("abort", () => preferences.disconnect(), { once: true })
  ;(scrollRoot ?? window).addEventListener("scroll", update, { passive: true, signal })
  update()
  for (const link of backToTop) {
    link.addEventListener(
      "click",
      (event) => {
        if (event.defaultPrevented || !isPrimaryNavigation(event)) return
        event.preventDefault()
        moveSiteReading(
          [0, 0],
          matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        )
      },
      { signal },
    )
  }
}
