const menuSurfaceSelector =
  ':is([data-slot="select-content"][data-open] [data-slot="select-list"], [data-slot="menu-content"].docs-control-menu--actions[data-open], .docs-dev-navigation-destination > ul)'
const tabSurfaceSelector =
  ':is(.prose [data-docs-content-tabs], .prose .docs-tabs > [data-slot="tabs"]) > [role="tablist"]'
const outlineSurfaceSelector = ":is(.outline, .islands-compact-outline) [data-docs-toc]"
const frameworkSurfaces =
  '[data-docs-select-options][data-open] [data-slot="select-list"], ' + outlineSurfaceSelector
const surfaceSelector = `:is(.bar [data-docs-nav="primary"], .sidebar .nav-desktop, .sidebar [data-docs-nav="mobile-sidebar"], .outline-actions), ${outlineSurfaceSelector}, ${menuSurfaceSelector}, ${tabSurfaceSelector}`
const menuItemSelector =
  ':is([data-slot="select-item"], [data-slot="menu-item"], [data-docs-popup-option])'
const itemSelector = `a[href], summary, [data-slot="collapsible-trigger"], .outline-actions button, ${menuItemSelector}, [role="tab"]`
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

export function mountNavigationHover(
  signal: AbortSignal,
  initial?: PointerEvent,
  options: { frameworkSurfacesOnly?: boolean; enabled?: () => boolean } = {},
) {
  const surfaces = options.frameworkSurfacesOnly ? frameworkSurfaces : surfaceSelector
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)")
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)")
  const marker = document.createElement("span")
  marker.className = "islands-hover-indicator"
  marker.setAttribute("aria-hidden", "true")
  let item: HTMLElement | undefined
  let horizontalMotion: { center: HoverAxis; width: HoverAxis } | undefined
  let horizontalFrame = 0
  let horizontalTime = 0

  function paintHorizontalMarker(center: number, width: number) {
    marker.style.transform = `translateX(${center - width / 2}px)`
    marker.style.width = `${width}px`
  }

  function updateHorizontalMarker(time: number) {
    horizontalFrame = 0
    if (!horizontalMotion) return
    const elapsed = Math.max(0, time - horizontalTime)
    horizontalTime = time
    const centerSettled = advanceHoverAxis(horizontalMotion.center, elapsed)
    const widthSettled = advanceHoverAxis(horizontalMotion.width, elapsed)
    paintHorizontalMarker(horizontalMotion.center.position, horizontalMotion.width.position)
    if (!centerSettled || !widthSettled)
      horizontalFrame = window.requestAnimationFrame(updateHorizontalMarker)
  }

  function targetHorizontalMarker(left: number, width: number) {
    const center = left + width / 2
    if (
      horizontalMotion &&
      !marker.hasAttribute("data-visible") &&
      Number(getComputedStyle(marker).opacity) === 0
    )
      resetHorizontalMotion()
    if (!horizontalMotion) {
      horizontalMotion = {
        center: { position: center, target: center, velocity: 0 },
        width: { position: width, target: width, velocity: 0 },
      }
      paintHorizontalMarker(center, width)
      return
    }
    horizontalMotion.center.target = center
    horizontalMotion.width.target = width
    if (!horizontalFrame) {
      horizontalTime = performance.now()
      horizontalFrame = window.requestAnimationFrame(updateHorizontalMarker)
    }
  }

  function cancelHorizontalFrame() {
    if (horizontalFrame) window.cancelAnimationFrame(horizontalFrame)
    horizontalFrame = 0
  }

  function resetHorizontalMotion() {
    cancelHorizontalFrame()
    horizontalMotion = undefined
  }

  function hide() {
    const surface = marker.parentElement
    if (item && horizontalMotion && surface?.matches(tabSurfaceSelector)) {
      cancelHorizontalFrame()
      for (const axis of [horizontalMotion.center, horizontalMotion.width]) {
        axis.target = axis.position
        axis.velocity = 0
      }
    }
    item?.removeAttribute("data-hover-indicator-target")
    item = undefined
    marker.removeAttribute("data-visible")
    if (surface?.matches(menuSurfaceSelector)) delete marker.dataset.moving
  }

  function dismiss() {
    hide()
    resetHorizontalMotion()
  }

  function aim(event: PointerEvent) {
    if (
      event.pointerType === "touch" ||
      !finePointer.matches ||
      reducedMotion.matches ||
      options.enabled?.() === false
    )
      return
    if (!(event.target instanceof Element)) return
    const surface = event.target.closest<HTMLElement>(surfaces)
    if (
      options.frameworkSurfacesOnly &&
      surface?.matches(outlineSurfaceSelector) &&
      surface.closest("[data-docs-style-isolate]")
    ) {
      hide()
      return
    }
    if (marker.parentElement !== surface) hide()
    const next = event.target.closest<HTMLElement>(itemSelector)
    const tabs = surface?.matches(tabSurfaceSelector)
    if (
      !surface ||
      !next ||
      !surface.contains(next) ||
      next === item ||
      (tabs && next.closest('[role="tablist"]') !== surface) ||
      next.closest('[hidden], [inert], [data-disabled], [aria-disabled="true"], :disabled')
    )
      return

    if (surface.matches(menuSurfaceSelector)) {
      const popup =
        surface.closest<HTMLElement>('[data-slot="select-content"], .docs-control-menu') ?? surface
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
      resetHorizontalMotion()
      surface.append(marker)
    }
    const parent = surface.getBoundingClientRect()
    const bounds = next.getBoundingClientRect()
    const left = bounds.left - parent.left + surface.scrollLeft - surface.clientLeft
    const top = bounds.top - parent.top + surface.scrollTop - surface.clientTop
    const radius = getComputedStyle(next).borderRadius
    const horizontal =
      surface.matches('.bar > [data-docs-nav="primary"]') ||
      (tabs && surface.dataset.orientation !== "vertical")
    const previous = !horizontal && item && marker.getBoundingClientRect()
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
    if (horizontal) {
      marker.style.left = "0"
      marker.style.right = "auto"
      targetHorizontalMarker(left, bounds.width)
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
  document.addEventListener("dragstart", dismiss, { signal })
  document.addEventListener(
    "pointerdown",
    () => {
      if (marker.parentElement?.matches(menuSurfaceSelector)) hide()
    },
    { passive: true, signal },
  )
  document.addEventListener(
    "scroll",
    (event) => {
      const list = marker.parentElement
      if (
        list?.matches(menuSurfaceSelector) &&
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

export function startNavigationHover(initial: PointerEvent, enabled: () => boolean) {
  const root = document.documentElement
  let lifetime: AbortController | undefined
  function sync(first?: PointerEvent) {
    if (!enabled()) {
      lifetime?.abort()
      lifetime = undefined
    } else if (!lifetime) {
      lifetime = new AbortController()
      mountNavigationHover(lifetime.signal, first)
    }
  }
  const observer = new MutationObserver(() => sync())
  observer.observe(root, {
    attributeFilter: ["data-docs-islands-theme", "data-docs-preset", "data-docs-ui-motion-off"],
  })
  window.addEventListener("pagehide", (event) => {
    if (event.persisted) return
    observer.disconnect()
    lifetime?.abort()
  })
  sync(initial)
}
