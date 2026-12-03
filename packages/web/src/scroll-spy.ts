import { findSurfaceAnchor, fragmentAnchor } from "./anchor-navigation.js"

/** Observe one host surface, sharing one frame and one listener across all its TOC copies. */
export function createScrollSpyBehavior(options: {
  surface: Document | HTMLElement
  scrollRoot?: HTMLElement
  links(): HTMLAnchorElement[]
  target?(anchor: string): Element | null
  signal?: AbortSignal
  observeChanges?: boolean
}) {
  const { surface, scrollRoot } = options
  const win = (surface.nodeType === 9 ? (surface as Document) : surface.ownerDocument)!.defaultView!
  const controller = new win.AbortController()
  const signal = controller.signal
  let frame = 0
  let entries: { link: HTMLAnchorElement; target: Element }[] = []
  let ordered: Element[] = []
  let active: Element | undefined
  function update() {
    frame = 0
    const cutoff = scrollRoot
      ? scrollRoot.getBoundingClientRect().top + scrollRoot.clientHeight / 4
      : win.innerHeight / 4
    const current = ordered.findLast((target) => {
      const rect = target.getBoundingClientRect()
      return rect.top <= cutoff && rect.height > 0 && target.checkVisibility?.() !== false
    })
    if (current === active) return
    active = current
    for (const { link, target } of entries) {
      if (target === current) link.setAttribute("aria-current", "location")
      else link.removeAttribute("aria-current")
    }
  }
  function schedule() {
    if (!frame && !signal.aborted) frame = win.requestAnimationFrame(update)
  }
  function refresh() {
    if (signal.aborted) return
    for (const { link } of entries) link.removeAttribute("aria-current")
    entries = options.links().flatMap((link) => {
      const anchor = fragmentAnchor(link.hash)
      if (anchor === undefined) return []
      const target = options.target
        ? options.target(anchor)
        : findSurfaceAnchor(scrollRoot ?? surface, anchor)
      if (!target || !surface.contains(target) || (scrollRoot && !scrollRoot.contains(target)))
        return []
      return [
        {
          link,
          target: target.matches("section")
            ? (target.querySelector(":scope > h2") ?? target)
            : target,
        },
      ]
    })
    ordered = [...new Set(entries.map((entry) => entry.target))].sort((left, right) =>
      left === right ? 0 : left.compareDocumentPosition(right) & 4 ? -1 : 1,
    )
    active = undefined
    for (const { link } of entries) link.removeAttribute("aria-current")
    schedule()
  }
  // Switching tabs or opening a disclosure changes heading visibility without moving the scroll root.
  const observer = new win.MutationObserver((records) => {
    if (
      records.some(
        (record) =>
          record.type === "childList" ||
          record.attributeName === "id" ||
          record.attributeName === "href",
      )
    )
      refresh()
    else schedule()
  })
  const resize = scrollRoot && win.ResizeObserver ? new win.ResizeObserver(schedule) : undefined
  function destroy() {
    controller.abort()
    observer.disconnect()
    resize?.disconnect()
    win.cancelAnimationFrame(frame)
    options.signal?.removeEventListener("abort", destroy)
  }
  if (options.signal?.aborted) destroy()
  else {
    observer.observe(surface, {
      attributes: true,
      attributeFilter: options.observeChanges
        ? ["hidden", "open", "id", "href"]
        : ["hidden", "open"],
      childList: !!options.observeChanges,
      subtree: true,
    })
    if (scrollRoot) resize?.observe(scrollRoot)
    surface.addEventListener("load", schedule, { capture: true, signal })
    ;(scrollRoot ?? win).addEventListener("scroll", schedule, { passive: true, signal })
    win.addEventListener("resize", schedule, { signal })
    options.signal?.addEventListener("abort", destroy, { once: true })
    refresh()
  }
  return { refresh, destroy }
}
