/** Let the browser handle modified clicks and non-primary buttons on real links. */
export function isPrimaryNavigation(event: Event) {
  return (
    !("button" in event && event.button !== 0) &&
    !("ctrlKey" in event && event.ctrlKey) &&
    !("metaKey" in event && event.metaKey) &&
    !("shiftKey" in event && event.shiftKey) &&
    !("altKey" in event && event.altKey)
  )
}

export function anchorHref(anchor: string) {
  return "#" + encodeURIComponent(anchor)
}

export function createHeadingBehavior(
  anchor: string,
  page: () => URL,
  write = (text: string) => navigator.clipboard.writeText(text),
) {
  const href = anchorHref(anchor)
  return { anchor, href, copy: () => write(new URL(href, page()).href) }
}

export function fragmentAnchor(hash: string) {
  if (hash[0] !== "#") return
  try {
    return decodeURIComponent(hash.slice(1))
  } catch {
    return
  }
}

/** Resolve the target inside this document surface even when another embedded document uses the same ID. */
export function findSurfaceAnchor(
  surface: Document | HTMLElement,
  anchor: string,
): HTMLElement | null {
  if (!anchor) return null
  if (surface.nodeType === 9) return (surface as Document).getElementById(anchor)
  const element = surface as HTMLElement
  if (element.id === anchor) return element
  const css = element.ownerDocument.defaultView?.CSS
  return css ? element.querySelector<HTMLElement>("#" + css.escape(anchor)) : null
}

/** Instance-local DOM IDs leave publication and Reader anchor identities intact. */
export function documentAnchorId(anchor: string, prefix?: string) {
  return prefix ? encodeURIComponent(prefix) + ":" + anchor : anchor
}

/** Navigate an exact anchor. A unique fragment remains addressable when a pane handles scrolling. */
export function createAnchorNavigationBehavior(options: {
  surface: Document | HTMLElement
  scrollRoot?: HTMLElement
  local?: boolean
  target?(anchor: string): HTMLElement | null
  navigated?(anchor: string): void
}) {
  const { surface, scrollRoot, local } = options
  const document = surface.nodeType === 9 ? (surface as Document) : surface.ownerDocument!
  function target(anchor: string) {
    const element = options.target
      ? options.target(anchor)
      : findSurfaceAnchor(scrollRoot ?? surface, anchor)
    return element && surface.contains(element) && (!scrollRoot || scrollRoot.contains(element))
      ? element
      : null
  }
  function scroll(element: HTMLElement, intent: { smooth?: boolean; focus?: boolean }) {
    const win = document.defaultView!
    const behavior =
      intent.smooth && !win.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "smooth"
        : "instant"
    if (scrollRoot) {
      const margin = parseFloat(win.getComputedStyle(element).scrollMarginTop) || 0
      const padding = parseFloat(win.getComputedStyle(scrollRoot).scrollPaddingTop) || 0
      const top =
        scrollRoot.scrollTop +
        element.getBoundingClientRect().top -
        scrollRoot.getBoundingClientRect().top -
        scrollRoot.clientTop -
        margin -
        padding
      scrollRoot.scrollTo({ top, behavior })
    } else if (!local) element.scrollIntoView({ block: "start", behavior })
    if (intent.focus) {
      const temporary = !element.hasAttribute("tabindex") && element.tabIndex < 0
      if (temporary) element.setAttribute("tabindex", "-1")
      element.focus({ preventScroll: true })
      if (temporary)
        element.addEventListener("blur", () => element.removeAttribute("tabindex"), { once: true })
    }
  }
  return {
    href: anchorHref,
    open(anchor: string, intent: { smooth?: boolean; focus?: boolean } = {}) {
      const element = target(anchor)
      if (!element) return false
      scroll(element, intent)
      options.navigated?.(anchor)
      return true
    },
    openLocalFragment(hash: string) {
      const anchor = fragmentAnchor(hash)
      if (!anchor) return false
      const element = target(anchor)
      if (!element) return false
      if (local) {
        if (element.getClientRects().length) scroll(element, { focus: true })
        options.navigated?.(anchor)
        return true
      }
      const win = document.defaultView!
      const unique = document.querySelectorAll("#" + win.CSS.escape(anchor)).length === 1
      if (unique && !scrollRoot) return false
      if (unique && win.location.hash !== hash) {
        const oldURL = win.location.href
        win.history.pushState(win.history.state, "", hash)
        win.dispatchEvent(
          new win.HashChangeEvent("hashchange", { oldURL, newURL: win.location.href }),
        )
      }
      if (element.getClientRects().length) scroll(element, { focus: true })
      options.navigated?.(anchor)
      return true
    },
  }
}

export function readingScrollRoot(surface: HTMLElement) {
  const owner = surface.closest("[data-docs-page]")
  const selector = "[data-docs-scroll-root]"
  if (surface.matches(selector)) return surface
  const child = Array.from(surface.querySelectorAll<HTMLElement>(selector)).find(
    (root) => root.closest("[data-docs-page]") === owner,
  )
  if (child) return child
  if (
    owner instanceof surface.ownerDocument.defaultView!.HTMLElement &&
    owner.hasAttribute("data-docs-local")
  )
    return owner
  return surface.closest<HTMLElement>(selector) ?? undefined
}
