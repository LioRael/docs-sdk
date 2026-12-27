import { isPrimaryNavigation } from "@docs-sdk-dev/web/anchor-navigation"
import { createScrollSpyBehavior } from "@docs-sdk-dev/web/scroll-spy"
import { moveSiteReading, siteReadingPane } from "./site-reading.ts"
import { mountOutlineDisclosure } from "./outline-disclosure.ts"
import { mountConfiguredOutlineDock } from "./outline-dock-entry.ts"
import { outlineTitle } from "./outline-title.ts"
import { outlineRange } from "virtual:docs-client-features"

// Move only the outline's own scrollport. scrollIntoView can also move the reading pane.
function followOutline(panel: HTMLElement, signal: AbortSignal) {
  function reveal() {
    const height = panel.clientHeight
    if (!height || panel.scrollHeight <= height || panel.inert) return
    const current = panel.querySelector<HTMLElement>('[data-docs-toc] a[aria-current="location"]')
    const range = panel.querySelectorAll<HTMLElement>("[data-docs-toc] a[data-viewport-active]")
    const active = current ?? range[0]
    if (!active) {
      panel.scrollTop = 0
      return
    }
    const rect = active.getBoundingClientRect()
    if (!rect.height) return
    const top = panel.getBoundingClientRect().top + panel.clientTop
    const margin = Math.min(rect.height * 1.5, height / 6)
    let start = Math.min(rect.top, range[0]?.getBoundingClientRect().top ?? rect.top)
    let end = Math.max(
      rect.bottom,
      range[range.length - 1]?.getBoundingClientRect().bottom ?? rect.bottom,
    )
    // A dense page can highlight more headings than fit. Keep the current one in view.
    if (end - start > height - 2 * margin) {
      start = rect.top
      end = rect.bottom
    }
    const before = start - top - margin
    const after = end - top - height + margin
    if (before < -1 || after > 1) panel.scrollTop += before < -1 ? before : after
  }
  // A compact outline can open or change size without a change of heading.
  const resize = new ResizeObserver(reveal)
  resize.observe(panel)
  const changes = new MutationObserver(reveal)
  changes.observe(panel, {
    attributes: true,
    attributeFilter: ["aria-current", "data-viewport-active"],
    subtree: true,
  })
  signal.addEventListener(
    "abort",
    () => {
      resize.disconnect()
      changes.disconnect()
    },
    { once: true },
  )
}

export function mount(signal: AbortSignal) {
  for (const panel of document.querySelectorAll<HTMLElement>(
    '[data-slot="docs-outline"], [data-docs-compact-outline] > nav',
  )) {
    if (panel.querySelector("[data-docs-toc]")) followOutline(panel, signal)
  }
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
    maxOffset: scrollRoot?.closest('[data-reference-kind="module"]')
      ? 112
      : scrollRoot?.closest("[data-docs-reference]")
        ? 60
        : undefined,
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
