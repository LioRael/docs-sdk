import {
  createAnchorNavigationBehavior,
  documentAnchorId,
  findSurfaceAnchor,
  fragmentAnchor,
  isPrimaryNavigation,
  readingScrollRoot,
} from "./anchor-navigation.js"

/** Observe one host surface, sharing one frame and one listener across all its TOC copies. */
export function createScrollSpyBehavior(options: {
  surface: Document | HTMLElement
  scrollRoot?: HTMLElement
  /** Limit the activation line for compact lists of adjacent headings. */
  maxOffset?: number
  links(): HTMLAnchorElement[]
  target?(anchor: string): Element | null
  preferredTarget?(targets: readonly Element[]): Element | undefined
  signal?: AbortSignal
  observeChanges?: boolean
  onRefresh?(): void
  onChange?(anchor: string | undefined): void
}) {
  const { surface, scrollRoot } = options
  const win = ((surface.ownerDocument ?? surface) as Document).defaultView!
  const controller = new win.AbortController()
  const signal = controller.signal
  let frame = 0
  let entries: { link: HTMLAnchorElement; target: Element; anchor: string }[] = []
  let ordered: Element[] = []
  let active: Element | undefined
  let activeAnchor: string | undefined
  function update() {
    frame = 0
    if (scrollRoot?.inert) return
    const cutoff = scrollRoot
      ? scrollRoot.getBoundingClientRect().top +
        scrollRoot.clientTop +
        Math.min(scrollRoot.clientHeight / 4, options.maxOffset ?? Infinity)
      : win.innerHeight / 4
    const current =
      options.preferredTarget?.(ordered) ??
      ordered.findLast((target) => {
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
      if (!target || !surface.contains(target) || scrollRoot?.contains(target) === false) return []
      return [
        {
          link,
          anchor: link.dataset.docsOutlineAnchor ?? anchor,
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
    options.onRefresh?.()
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
    else {
      options.onRefresh?.()
      schedule()
    }
  })
  const resize = win.ResizeObserver && new win.ResizeObserver(schedule)
  function destroy() {
    if (signal.aborted) return
    controller.abort()
    for (const { link } of entries) link.removeAttribute("aria-current")
    entries = []
    ordered = []
    active = activeAnchor = undefined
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
    if (surface.ownerDocument) resize?.observe(surface as HTMLElement)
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
  return mountDocumentOutline(surface, { ...options, signal })
}

function bindDocumentOutline(surface: HTMLElement, options: DocumentOutlineOptions) {
  const { scrollRoot, signal } = options
  const root = scrollRoot && surface.contains(scrollRoot) ? scrollRoot : surface
  const local = surface.hasAttribute("data-docs-local")
  const owner = surface.closest(pageSelector)
  const owns = (element: Element) => element.closest(pageSelector) === owner
  const target = (anchor: string) => {
    const css = surface.ownerDocument.defaultView!.CSS
    const selector = "#" + css.escape(anchor)
    const matches = Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(owns)
    if (root.matches(selector) && owns(root)) matches.unshift(root)
    return matches.length === 1 ? matches[0]! : null
  }
  const anchors = createAnchorNavigationBehavior({
    surface,
    scrollRoot: local ? (scrollRoot ?? surface) : scrollRoot,
    local,
    target,
    navigated(anchor) {
      const prefix = surface.dataset.docsAnchorPrefix
      const scopedPrefix = prefix && documentAnchorId("", prefix)
      options.navigated?.(
        scopedPrefix && anchor.startsWith(scopedPrefix)
          ? anchor.slice(scopedPrefix.length)
          : anchor,
      )
    },
  })
  const win = surface.ownerDocument.defaultView!
  let handlingClick = false
  let pending = local ? undefined : fragmentAnchor(win.location.hash)
  if (pending && !scrollRoot && target(pending)) pending = undefined
  function restoreFragment() {
    if (!pending) return
    const element = target(pending)
    if (!element || (!local && surface.ownerDocument.getElementById(pending) !== element)) return
    if (!element.getClientRects().length) return
    anchors.open(pending)
    pending = undefined
  }
  if (local) {
    const readTarget = () => {
      const anchor = surface.dataset.docsTargetAnchor
      pending = anchor ? documentAnchorId(anchor, surface.dataset.docsAnchorPrefix) : undefined
      restoreFragment()
    }
    const observer = new win.MutationObserver(readTarget)
    observer.observe(surface, { attributes: true, attributeFilter: ["data-docs-target-anchor"] })
    signal.addEventListener("abort", () => observer.disconnect(), { once: true })
    readTarget()
  } else
    win.addEventListener(
      "hashchange",
      () => {
        if (handlingClick) return
        pending = fragmentAnchor(win.location.hash)
        if (pending && !scrollRoot && target(pending)) pending = undefined
        restoreFragment()
      },
      { signal },
    )
  const spy = createScrollSpyBehavior({
    surface,
    scrollRoot: local ? (scrollRoot ?? surface) : scrollRoot,
    target,
    signal,
    observeChanges: true,
    onRefresh: restoreFragment,
    onChange: options.onChange,
    links: () =>
      Array.from(surface.querySelectorAll<HTMLAnchorElement>(outlineLinkSelector)).filter(owns),
  })
  surface.addEventListener(
    "click",
    (event) => {
      if (
        event.defaultPrevented ||
        !isPrimaryNavigation(event) ||
        !(event.target instanceof win.Element)
      )
        return
      const link = event.target.closest<HTMLAnchorElement>(
        local ? "a[href^='#']" : outlineLinkSelector,
      )
      if (
        !link ||
        !owns(link) ||
        link.hasAttribute("download") ||
        (link.target && link.target !== "_self")
      )
        return
      const fragment = fragmentAnchor(link.hash)
      if (!fragment) return
      const id =
        local && !target(fragment)
          ? documentAnchorId(fragment, surface.dataset.docsAnchorPrefix)
          : fragment
      const element = target(id)
      if (!element) {
        event.preventDefault()
        return
      }
      if (!element.getClientRects().length) pending = id
      handlingClick = true
      try {
        if (anchors.openLocalFragment(anchors.href(id))) event.preventDefault()
      } finally {
        handlingClick = false
      }
    },
    { signal },
  )
  return {
    ...spy,
    open: (anchor: string, intent?: Parameters<typeof anchors.open>[1]) =>
      anchors.open(documentAnchorId(anchor, surface.dataset.docsAnchorPrefix), intent),
  }
}

function observeDocumentOutline(surface: HTMLElement, options: DocumentOutlineOptions) {
  if (options.scrollRoot) return bindDocumentOutline(surface, options)
  const win = surface.ownerDocument.defaultView!
  let root: HTMLElement | undefined
  let lifetime: AbortController | undefined
  let binding: ReturnType<typeof bindDocumentOutline>
  function refresh() {
    const scrollRoot = readingScrollRoot(surface)
    const selected =
      surface.hasAttribute("data-docs-local") && scrollRoot && !surface.contains(scrollRoot)
        ? surface
        : scrollRoot
    if (lifetime && selected === root) return
    const previous = binding?.current()
    root = selected
    lifetime?.abort()
    lifetime = new win.AbortController()
    binding = bindDocumentOutline(surface, {
      ...options,
      scrollRoot: root,
      signal: lifetime.signal,
    })
    if (previous !== undefined) options.onChange?.(undefined)
  }
  const observer = new win.MutationObserver(refresh)
  observer.observe(surface, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-docs-scroll-root"],
  })
  const destroy = () => {
    observer.disconnect()
    lifetime?.abort()
  }
  options.signal.addEventListener("abort", destroy, { once: true })
  refresh()
  return {
    current: () => binding.current(),
    open: (...args: Parameters<typeof binding.open>) => binding.open(...args),
    refresh: () => {
      refresh()
      binding.refresh()
    },
    destroy,
  }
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
    const binding = observeDocumentOutline(surface, {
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
  return {
    current: () => (listeners.has(lease) ? binding.current() : undefined),
    open: (...args: Parameters<typeof binding.open>) =>
      listeners.has(lease) && binding.open(...args),
    refresh: () => {
      if (listeners.has(lease)) binding.refresh()
    },
    destroy,
  }
}
