const menuSurfaceSelector = '[data-slot="select-content"][data-open] [data-slot="select-list"]'
const surfaceSelector = `:is(.bar [data-docs-nav="primary"], .sidebar .nav-desktop, .sidebar [data-docs-nav="mobile-sidebar"], .outline [data-docs-toc], .islands-compact-outline [data-docs-toc], .outline-actions), ${menuSurfaceSelector}`
const menuItemSelector = '[data-slot="select-item"]'
const itemSelector = `a[href], summary, [data-slot="collapsible-trigger"], .outline-actions button, ${menuItemSelector}`
const maximumSlidingOptions = 6

type HoverAxis = { position: number; velocity: number; target: number }

function advanceHoverAxis(axis: HoverAxis, elapsed: number) {
  // Critical damping keeps velocity continuous when the hovered target changes.
  const response = 0.055
  const offset = axis.position - axis.target
  const slope = axis.velocity + response * offset
  const decay = Math.exp(-response * elapsed)
  axis.position = axis.target + (offset + slope * elapsed) * decay
  axis.velocity = (axis.velocity - response * slope * elapsed) * decay
  const settled = Math.abs(axis.position - axis.target) < 0.2 && Math.abs(axis.velocity) < 0.02
  if (settled) {
    axis.position = axis.target
    axis.velocity = 0
  }
  return settled
}

function mountNavigationHover(signal: AbortSignal, initial?: PointerEvent) {
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)")
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)")
  const marker = document.createElement("span")
  marker.className = "islands-hover-indicator"
  marker.setAttribute("aria-hidden", "true")
  let item: HTMLElement | undefined
  let headerMotion: { center: HoverAxis; width: HoverAxis } | undefined
  let headerFrame = 0
  let headerTime = 0

  function paintHeaderMarker(center: number, width: number) {
    marker.style.transform = `translateX(${center - width / 2}px)`
    marker.style.width = `${width}px`
  }

  function updateHeaderMarker(time: number) {
    headerFrame = 0
    if (!headerMotion) return
    const elapsed = Math.max(0, time - headerTime)
    headerTime = time
    const centerSettled = advanceHoverAxis(headerMotion.center, elapsed)
    const widthSettled = advanceHoverAxis(headerMotion.width, elapsed)
    paintHeaderMarker(headerMotion.center.position, headerMotion.width.position)
    if (!centerSettled || !widthSettled)
      headerFrame = window.requestAnimationFrame(updateHeaderMarker)
  }

  function targetHeaderMarker(left: number, width: number) {
    const center = left + width / 2
    if (
      headerMotion &&
      !marker.hasAttribute("data-visible") &&
      Number(getComputedStyle(marker).opacity) === 0
    )
      resetHeaderMotion()
    if (!headerMotion) {
      headerMotion = {
        center: { position: center, target: center, velocity: 0 },
        width: { position: width, target: width, velocity: 0 },
      }
      paintHeaderMarker(center, width)
      return
    }
    headerMotion.center.target = center
    headerMotion.width.target = width
    if (!headerFrame) {
      headerTime = performance.now()
      headerFrame = window.requestAnimationFrame(updateHeaderMarker)
    }
  }

  function resetHeaderMotion() {
    if (headerFrame) window.cancelAnimationFrame(headerFrame)
    headerFrame = 0
    headerMotion = undefined
  }

  function hide() {
    item?.removeAttribute("data-hover-indicator-target")
    item = undefined
    marker.removeAttribute("data-visible")
    if (marker.parentElement?.matches('[data-slot="select-list"]')) delete marker.dataset.moving
  }

  function dismiss() {
    hide()
    resetHeaderMotion()
  }

  function aim(event: PointerEvent) {
    if (event.pointerType === "touch" || !finePointer.matches || reducedMotion.matches) return
    if (!(event.target instanceof Element)) return
    const surface = event.target.closest<HTMLElement>(surfaceSelector)
    if (marker.parentElement !== surface) hide()
    const next = event.target.closest<HTMLElement>(itemSelector)
    if (
      !surface ||
      !next ||
      !surface.contains(next) ||
      next === item ||
      next.closest("[hidden], [inert], [data-disabled], :disabled")
    )
      return

    if (surface.matches(menuSurfaceSelector)) {
      const popup = surface.closest<HTMLElement>('[data-slot="select-content"]')!
      if (
        surface.querySelectorAll(menuItemSelector).length > maximumSlidingOptions ||
        popup.scrollHeight > popup.clientHeight + 1 ||
        surface.scrollHeight > surface.clientHeight + 1
      ) {
        hide()
        return
      }
    }

    if (marker.parentElement !== surface) {
      resetHeaderMotion()
      surface.append(marker)
    }
    const parent = surface.getBoundingClientRect()
    const bounds = next.getBoundingClientRect()
    const left = bounds.left - parent.left + surface.scrollLeft - surface.clientLeft
    const top = bounds.top - parent.top + surface.scrollTop - surface.clientTop
    const radius = getComputedStyle(next).borderRadius
    const header = surface.matches('.bar > [data-docs-nav="primary"]')
    const previous = !header && item && marker.getBoundingClientRect()
    delete marker.dataset.moving
    if (previous) {
      const horizontal = bounds.left + bounds.width / 2 - previous.left - previous.width / 2
      const vertical = bounds.top + bounds.height / 2 - previous.top - previous.height / 2
      if (Math.abs(horizontal) > Math.abs(vertical)) {
        if (Math.abs(horizontal) <= 3 * Math.max(bounds.width, previous.width))
          marker.dataset.moving = horizontal > 0 ? "right" : "left"
      } else if (Math.abs(vertical) <= 3 * Math.max(bounds.height, previous.height)) {
        marker.dataset.moving = vertical > 0 ? "bottom" : "top"
      }
    }
    item?.removeAttribute("data-hover-indicator-target")
    item = next
    item.setAttribute("data-hover-indicator-target", "")
    marker.style.top = `${top}px`
    marker.style.bottom = `${surface.clientHeight - top - bounds.height}px`
    marker.style.borderRadius = radius
    if (header) {
      marker.style.left = "0"
      marker.style.right = "auto"
      targetHeaderMarker(left, bounds.width)
    } else {
      marker.style.left = `${left}px`
      marker.style.right = `${surface.clientWidth - left - bounds.width}px`
      marker.style.width = ""
      marker.style.transform = ""
    }
    marker.setAttribute("data-visible", "")
  }
  document.addEventListener("pointerover", aim, { passive: true, signal })
  if (initial?.target instanceof Element && initial.target.matches(":hover")) aim(initial)
  document.addEventListener(
    "pointerout",
    (event) => {
      if (
        item &&
        !(
          event.relatedTarget instanceof Node && marker.parentElement?.contains(event.relatedTarget)
        )
      )
        hide()
    },
    { passive: true, signal },
  )
  document.addEventListener("keydown", dismiss, { signal })
  document.addEventListener(
    "pointerdown",
    () => {
      if (marker.parentElement?.matches('[data-slot="select-list"]')) hide()
    },
    { passive: true, signal },
  )
  document.addEventListener(
    "scroll",
    (event) => {
      const list = marker.parentElement
      if (
        list?.matches('[data-slot="select-list"]') &&
        event.target instanceof Element &&
        event.target.contains(list)
      )
        hide()
    },
    { capture: true, passive: true, signal },
  )
  reducedMotion.addEventListener("change", dismiss, { signal })
  signal.addEventListener(
    "abort",
    () => {
      dismiss()
      marker.remove()
    },
    { once: true },
  )
}

export function startNavigationHover(initial: PointerEvent) {
  const root = document.documentElement
  let lifetime: AbortController | undefined
  function sync(first?: PointerEvent) {
    if (!root.hasAttribute("data-docs-islands-theme")) {
      lifetime?.abort()
      lifetime = undefined
    } else if (!lifetime) {
      lifetime = new AbortController()
      mountNavigationHover(lifetime.signal, first)
    }
  }
  const observer = new MutationObserver(() => sync())
  observer.observe(root, { attributeFilter: ["data-docs-islands-theme"] })
  window.addEventListener("pagehide", (event) => {
    if (event.persisted) return
    observer.disconnect()
    lifetime?.abort()
  })
  sync(initial)
}
