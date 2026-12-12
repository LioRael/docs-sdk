import type { Box } from "./selection-motion.ts"

// A new arrow key can arrive several times during one reveal. Keep a single
// critically damped trajectory in document coordinates, including its velocity.
// The 270 ms period gives a line time to clear the edge before the next repeat.
const rate = (2 * Math.PI) / 270
// Incipit's viewport gains seven half-lives in 650 ms. Use that initial
// velocity, then settle faster in the smaller scrolling pane of a Docs Site.
const launchRate = (7 * Math.LN2) / 650

export function editingViewport(pane: HTMLElement, signal: AbortSignal) {
  let flight: { top: number; target: number; speed: number; time: number } | undefined
  let applied = 0

  function cancel() {
    flight = undefined
  }

  // A wheel, touch or scrollbar gesture owns the viewport immediately.
  const options = { capture: true, passive: true, signal }
  pane.addEventListener("wheel", cancel, options)
  pane.addEventListener("touchstart", cancel, options)
  pane.ownerDocument.addEventListener("pointerdown", cancel, options)

  function follow(box: Box, scroll: number, reveal: boolean, now: number) {
    // Native navigation, scroll anchoring and host-driven scrolling can all
    // move the pane without a pointer event. Never pull against that movement.
    if (flight && scroll !== applied) cancel()
    if (!flight && !reveal) return scroll

    const limit = pane.scrollHeight - pane.clientHeight
    let low = 0
    let high = limit
    if (reveal && limit > 0) {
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
      if (target !== undefined) {
        if (flight) flight.target = target
        else if (target !== scroll)
          flight = { top: scroll, target, speed: (target - scroll) * launchRate, time: now }
      } else if (flight) {
        // Reversing back into the middle of the page releases the remaining
        // distance. Coast just far enough to use up the current velocity.
        flight.target = Math.max(0, Math.min(limit, flight.top + flight.speed / rate))
      }
    }
    if (!flight) return scroll

    const target = Math.min(limit, flight.target)
    const elapsed = Math.max(0, now - flight.time)
    const gap = flight.top - target
    const decay = Math.exp(-rate * elapsed)
    const drift = (flight.speed + rate * gap) * elapsed
    flight.top = Math.min(high, Math.max(low, target + (gap + drift) * decay))
    flight.speed = (flight.speed - rate * drift) * decay
    flight.time = now
    if (Math.abs(flight.top - target) < 0.25 && Math.abs(flight.speed) < 0.008) cancel()
    pane.scrollTo({ top: flight?.top ?? target, behavior: "instant" })
    applied = pane.scrollTop
    return applied
  }

  return { follow, cancel, moving: () => !!flight }
}
