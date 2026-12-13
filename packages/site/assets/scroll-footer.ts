import { siteReadingPane } from "./site-reading.ts"

export function mount(signal: AbortSignal) {
  const pane = siteReadingPane()
  const footer = document.querySelector<HTMLElement>(
    ":is(body, [data-docs-islands-shell]) > .site-footer",
  )
  if (!pane || !footer) return
  const root = document.documentElement
  const breakpoint = getComputedStyle(root).getPropertyValue("--islands-mobile-breakpoint").trim()
  const mobile = matchMedia(`(width <= ${breakpoint || "760px"})`)
  const update = () => {
    const mode =
      root.dataset.docsPreset === "default"
        ? mobile.matches
          ? root.dataset.docsMobileFooter
          : root.dataset.docsFooter
        : undefined
    const pending = mode === "scroll" && pane.scrollHeight - pane.clientHeight - pane.scrollTop > 1
    if (pending && !footer.inert && window.scrollY > 0)
      window.scrollTo({ top: 0, behavior: "instant" })
    root.toggleAttribute("data-docs-footer-pending", pending)
    footer.inert = pending
  }
  const resize = new ResizeObserver(update)
  resize.observe(pane)
  for (const child of pane.children) resize.observe(child)
  const preferences = new MutationObserver(update)
  preferences.observe(root, {
    attributes: true,
    attributeFilter: ["data-docs-footer", "data-docs-mobile-footer", "data-docs-preset"],
  })
  pane.addEventListener("scroll", update, { signal, passive: true })
  mobile.addEventListener("change", update, { signal })
  signal.addEventListener(
    "abort",
    () => {
      resize.disconnect()
      preferences.disconnect()
      root.removeAttribute("data-docs-footer-pending")
      footer.inert = false
    },
    { once: true },
  )
  update()
}
