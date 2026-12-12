import type { Box } from "./selection-motion.ts"

// A new arrow key can arrive several times during one reveal. Keep a single
// critically damped trajectory in document coordinates, including its velocity.
// The 270 ms period gives a line time to clear the edge before the next repeat.
const rate = (2 * Math.PI) / 270
// Incipit's viewport gains seven half-lives in 650 ms. Use that initial
// velocity, then settle faster in the smaller scrolling pane of a Docs Site.
const launchRate = (7 * Math.LN2) / 650
const manualHold = 650

export function editingViewport(pane: HTMLElement, signal: AbortSignal) {
  let flight: { top: number; target: number; speed: number; time: number } | undefined
  let applied = 0
  let heldUntil = 0
  let typewriter = false
  let following = false
  let start = 0
  let end = 0

  // Keep the ink and spring in the article's original coordinates. Extra
  // room belongs to the scroll pane, never to the editable document.
  const position = () => pane.scrollTop - start
  function setRoom(enabled: boolean) {
    const top = position()
    pane.removeAttribute("data-docs-editor-typewriter")
    pane.style.removeProperty("--docs-editor-half")
    start = end = 0
    if (enabled) {
      const style = getComputedStyle(pane)
      const half = Math.ceil(pane.clientHeight / 2)
      start = half - parseFloat(style.paddingTop)
      end = half - parseFloat(style.paddingBottom)
      pane.style.setProperty("--docs-editor-half", half + "px")
      pane.setAttribute("data-docs-editor-typewriter", "")
    }
    pane.scrollTo({ top: top + start, behavior: "instant" })
    applied = position()
  }

  function cancel() {
    flight = undefined
    if (!typewriter && pane.hasAttribute("data-docs-editor-typewriter")) setRoom(false)
  }

  function aim(scroll: number, target: number, now: number) {
    if (flight) {
      const distance = target - flight.top
      if (distance * flight.speed < 0) flight.speed = 0
      else if (Math.abs(flight.speed) > Math.abs(distance) * rate) flight.speed = distance * rate
      flight.target = target
    } else if (Math.abs(target - scroll) > 0.5)
      flight = { top: scroll, target, speed: (target - scroll) * launchRate, time: now }
  }

  function setTypewriter(enabled: boolean) {
    typewriter = enabled
    following = enabled
    heldUntil = 0
    if (enabled) {
      setRoom(true)
      return
    }
    // At either end, glide back into the normal scroll range before
    // removing the extra room. A toggle in the middle costs no movement.
    const top = position()
    const last = Math.max(0, pane.scrollHeight - pane.clientHeight - start - end)
    aim(top, Math.max(0, Math.min(last, top + (flight?.speed ?? 0) / rate)), performance.now())
    if (!flight) setRoom(false)
  }

  function release() {
    following = false
    cancel()
  }

  function manual() {
    release()
    heldUntil = performance.now() + manualHold
  }

  // A wheel, touch or scrollbar gesture owns the viewport immediately.
  const options = { capture: true, passive: true, signal }
  pane.addEventListener("wheel", manual, options)
  pane.addEventListener("touchstart", manual, options)
  pane.addEventListener("pointerdown", release, options)
  signal.addEventListener("abort", () => {
    if (pane.hasAttribute("data-docs-editor-typewriter")) setRoom(false)
  })

  function follow(box: Box, scroll: number, reveal: boolean, now: number) {
    // Native navigation, scroll anchoring and host-driven scrolling can all
    // move the pane without a pointer event. Never pull against that movement.
    if (flight && scroll !== applied) {
      manual()
      return position()
    }
    if (now < heldUntil || (!flight && !reveal)) return scroll

    const limit = pane.scrollHeight - pane.clientHeight - start
    let low = -start
    let high = limit
    if (typewriter) {
      following = true
      const bounds = pane.getBoundingClientRect()
      const center = scroll + box.y - bounds.top + (box.height - bounds.height) / 2
      aim(scroll, Math.max(low, Math.min(high, center)), now)
    } else if (reveal && !typewriter && !start && limit > 0) {
      const bounds = pane.getBoundingClientRect()
      const margin = Math.min(4 * box.height, bounds.height / 5)
      const above = box.y - bounds.top
      const below = bounds.bottom - box.y - box.height
      // Leave a line in reserve even if the next repeat arrives in one
      // frame. Otherwise the browser can recenter the pane before we draw.
      const reserve = Math.min(2 * box.height, margin)
      low = Math.min(limit, Math.max(0, scroll + reserve - below))
      high = Math.max(0, Math.min(limit, scroll + above - reserve))
      let target: number | undefined
      if (below < margin || (flight && flight.target > scroll && below < 2 * margin))
        target = Math.min(limit, scroll + 2 * margin - below)
      else if (above < margin || (flight && flight.target < scroll && above < 2 * margin))
        target = Math.max(0, scroll + above - 2 * margin)
      if (target !== undefined) aim(scroll, target, now)
      else if (flight) {
        // Reversing back into the middle of the page releases the remaining
        // distance. Coast just far enough to use up the current velocity.
        flight.target = Math.max(0, Math.min(limit, flight.top + flight.speed / rate))
      }
    }
    if (!flight) return scroll

    const target = Math.max(-start, Math.min(limit, flight.target))
    const elapsed = Math.max(0, now - flight.time)
    const gap = flight.top - target
    const decay = Math.exp(-rate * elapsed)
    const drift = (flight.speed + rate * gap) * elapsed
    flight.top = Math.min(high, Math.max(low, target + (gap + drift) * decay))
    flight.speed = (flight.speed - rate * drift) * decay
    flight.time = now
    const done = Math.abs(flight.top - target) < 0.25 && Math.abs(flight.speed) < 0.008
    pane.scrollTo({ top: (done ? target : flight.top) + start, behavior: "instant" })
    if (done) cancel()
    applied = position()
    return applied
  }

  return {
    follow,
    cancel,
    position,
    setTypewriter,
    resize() {
      if (typewriter) setRoom(true)
    },
    following: () => following,
    typewriter: () => typewriter,
    moving: () => !!flight,
  }
}
