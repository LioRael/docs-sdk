import {
  createAnchorNavigationBehavior,
  findSurfaceAnchor,
  fragmentAnchor,
  isPrimaryNavigation,
  readingScrollRoot,
} from "./anchor-navigation.js"

/** Observe one host surface, sharing one frame and one listener across all its TOC copies. */
export function createScrollSpyBehavior(options: {
  surface: Document | HTMLElement
  scrollRoot?: HTMLElement
  links(): HTMLAnchorElement[]
  target?(anchor: string): Element | null
  signal?: AbortSignal
  observeChanges?: boolean
  onChange?(anchor: string | undefined): void
}) {
  const { surface, scrollRoot } = options
  const win = (surface.nodeType === 9 ? (surface as Document) : surface.ownerDocument)!.defaultView!
  const controller = new win.AbortController()
  const signal = controller.signal
  let frame = 0
  let entries: { link: HTMLAnchorElement; target: Element; anchor: string }[] = []
  let ordered: Element[] = []
  let active: Element | undefined
  let activeAnchor: string | undefined
  function update() {
    frame = 0
    const cutoff = scrollRoot
      ? scrollRoot.getBoundingClientRect().top + scrollRoot.clientTop + scrollRoot.clientHeight / 4
      : win.innerHeight / 4
    const current = ordered.findLast((target) => {
      const rect = target.getBoundingClientRect()
      return (
        rect.top <= cutoff &&
        rect.height > 0 &&
        !target.closest("[inert], [aria-hidden='true']") &&
        target.checkVisibility?.({ visibilityProperty: true }) !== false
      )
    })
    if (current === active && (current || activeAnchor === undefined)) return
    active = current
    let anchor: string | undefined
    for (const entry of entries) {
      if (entry.target === current) {
        entry.link.setAttribute("aria-current", "location")
        anchor ??= entry.anchor
      } else entry.link.removeAttribute("aria-current")
    }
    if (anchor !== activeAnchor) {
      activeAnchor = anchor
      options.onChange?.(anchor)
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
          anchor,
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
    if (!ordered.length && activeAnchor !== undefined) {
      activeAnchor = undefined
      options.onChange?.(undefined)
    }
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
  const resize = win.ResizeObserver && new win.ResizeObserver(schedule)
  function destroy() {
    if (signal.aborted) return
    controller.abort()
    for (const { link } of entries) link.removeAttribute("aria-current")
    entries = []
    ordered = []
    active = undefined
    activeAnchor = undefined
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
        ? ["hidden", "open", "id", "href", "style", "class", "aria-hidden", "inert"]
        : ["hidden", "open"],
      childList: !!options.observeChanges,
      subtree: true,
    })
    if (surface.nodeType !== 9) resize?.observe(surface as HTMLElement)
    if (scrollRoot !== surface && scrollRoot) resize?.observe(scrollRoot)
    surface.addEventListener("load", schedule, { capture: true, signal })
    ;(scrollRoot ?? win).addEventListener("scroll", schedule, { passive: true, signal })
    win.addEventListener("resize", schedule, { signal })
    options.signal?.addEventListener("abort", destroy, { once: true })
    refresh()
  }
  return { refresh, destroy, current: () => activeAnchor }
}

const pageSelector = "[data-docs-page]"
const outlineLinkSelector = "[data-docs-toc] a[href^='#']"

type DocumentOutlineOptions = {
  scrollRoot?: HTMLElement
  signal: AbortSignal
  onChange?(anchor: string | undefined): void
  navigated?(anchor: string): void
}

/** Bind behavior to the closest document surface, including an embedded document. */
export function createOutlineBehavior(
  element: HTMLElement,
  options: Omit<DocumentOutlineOptions, "signal"> & { signal?: AbortSignal } = {},
) {
  const signal = options.signal ?? new element.ownerDocument.defaultView!.AbortController().signal
  const surface = element.closest<HTMLElement>(pageSelector) ?? element
  return mountDocumentOutline(surface, {
    ...options,
    signal,
    scrollRoot: options.scrollRoot ?? readingScrollRoot(surface),
  })
}

function bindDocumentOutline(surface: HTMLElement, options: DocumentOutlineOptions) {
  const { scrollRoot, signal } = options
  const root = scrollRoot && surface.contains(scrollRoot) ? scrollRoot : surface
  const owner = surface.closest(pageSelector)
  const owns = (element: Element) => element.closest(pageSelector) === owner
  const target = (anchor: string) => {
    const first = findSurfaceAnchor(root, anchor)
    if (!first || owns(first)) return first
    const css = surface.ownerDocument.defaultView?.CSS
    return css
      ? (Array.from(root.querySelectorAll<HTMLElement>("#" + css.escape(anchor))).find(owns) ??
          null)
      : null
  }
  const anchors = createAnchorNavigationBehavior({
    surface,
    scrollRoot,
    target,
    navigated: options.navigated,
  })
  const spy = createScrollSpyBehavior({
    surface,
    scrollRoot,
    target,
    signal,
    observeChanges: true,
    onChange: options.onChange,
    links: () =>
      Array.from(surface.querySelectorAll<HTMLAnchorElement>(outlineLinkSelector)).filter(owns),
  })
  const win = surface.ownerDocument.defaultView!
  surface.addEventListener(
    "click",
    (event) => {
      if (
        event.defaultPrevented ||
        !isPrimaryNavigation(event) ||
        !(event.target instanceof win.Element)
      )
        return
      const link = event.target.closest<HTMLAnchorElement>(outlineLinkSelector)
      if (
        !link ||
        !owns(link) ||
        link.hasAttribute("download") ||
        (link.target && link.target !== "_self")
      )
        return
      if (anchors.openLocalFragment(link.hash)) event.preventDefault()
    },
    { signal },
  )
  return { ...spy, open: anchors.open }
}

type SharedOutline = {
  binding: ReturnType<typeof bindDocumentOutline>
  owner: AbortController
  listeners: Set<DocumentOutlineOptions>
}
const outlineBindings = new WeakMap<HTMLElement, Map<HTMLElement | undefined, SharedOutline>>()

export function mountDocumentOutline(surface: HTMLElement, options: DocumentOutlineOptions) {
  const { scrollRoot, signal } = options
  if (signal.aborted)
    return { open: () => false, refresh() {}, destroy() {}, current: () => undefined }
  let bindings = outlineBindings.get(surface)
  if (!bindings) outlineBindings.set(surface, (bindings = new Map()))
  let shared = bindings.get(scrollRoot)
  if (!shared) {
    const owner = new surface.ownerDocument.defaultView!.AbortController()
    const listeners = new Set<DocumentOutlineOptions>()
    const binding = bindDocumentOutline(surface, {
      scrollRoot,
      signal: owner.signal,
      onChange: (anchor) => {
        for (const listener of listeners) listener.onChange?.(anchor)
      },
      navigated: (anchor) => {
        for (const listener of listeners) listener.navigated?.(anchor)
      },
    })
    bindings.set(scrollRoot, (shared = { owner, binding, listeners }))
  }
  const { binding, listeners, owner } = shared
  const lease = { ...options }
  listeners.add(lease)
  function destroy() {
    if (!listeners.delete(lease)) return
    signal.removeEventListener("abort", destroy)
    if (listeners.size) return
    bindings!.delete(scrollRoot)
    if (!bindings!.size) outlineBindings.delete(surface)
    owner.abort()
  }
  signal.addEventListener("abort", destroy, { once: true })
  return { ...binding, destroy }
}
