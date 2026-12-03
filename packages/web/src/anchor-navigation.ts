/** Navigate an exact heading on this surface. Its host owns URL/history and can opt into moving focus. */
export function createAnchorNavigationBehavior(options: {
  surface: Document | HTMLElement
  scrollRoot?: HTMLElement
  target(anchor: string): HTMLElement | null
  navigated?(anchor: string): void
}) {
  const { surface, scrollRoot } = options
  const document = surface.nodeType === 9 ? (surface as Document) : surface.ownerDocument!
  return {
    href: (anchor: string) => "#" + encodeURIComponent(anchor),
    open(anchor: string, intent: { smooth?: boolean; focus?: boolean } = {}) {
      const element = options.target(anchor)
      if (!element || !surface.contains(element) || (scrollRoot && !scrollRoot.contains(element)))
        return false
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
      } else element.scrollIntoView({ block: "start", behavior })
      if (intent.focus) {
        const temporary = !element.hasAttribute("tabindex") && element.tabIndex < 0
        if (temporary) element.setAttribute("tabindex", "-1")
        element.focus({ preventScroll: true })
        if (temporary)
          element.addEventListener("blur", () => element.removeAttribute("tabindex"), {
            once: true,
          })
      }
      options.navigated?.(anchor)
      return true
    },
  }
}
