const idleDelay = 450
const navigation = /^(?:Arrow(?:Left|Right|Up|Down)|Home|End|PageUp|PageDown)$/
const travelDuration = 160
const trailInset = 1
type CaretPosition = Pick<DOMRect, "x" | "y" | "height">
const damping = 6
// Sample a critically damped approach. No oscillation, and the last frame lands exactly.
const travelFrames = Array.from({ length: 9 }, (_, i) => {
  const t = i / 8
  const end = 1 - (1 + damping) * Math.exp(-damping)
  return { offset: t, distance: 1 - (1 - (1 + damping * t) * Math.exp(-damping * t)) / end }
})

/** Paint an idle cue behind the native caret without replacing it or moving the Selection. */
export function mountIslandsCaret(article: HTMLElement) {
  const doc = article.ownerDocument
  const win = doc.defaultView
  if (!win || !doc.documentElement.hasAttribute("data-docs-islands-theme")) return
  const view = win
  const motion = win.matchMedia(
    "(prefers-reduced-motion: no-preference) and (forced-colors: none) and (hover: hover) and (pointer: fine)",
  )
  const lifetime = new AbortController()
  const { signal } = lifetime
  const cue = doc.createElement("div")
  cue.className = "docs-dev-caret-cue"
  cue.setAttribute("aria-hidden", "true")
  cue.hidden = true
  const trail = doc.createElement("div")
  trail.className = "docs-dev-caret-travel"
  trail.setAttribute("aria-hidden", "true")
  trail.hidden = true
  doc.body.append(cue, trail)
  let travel: Animation | undefined
  let travelFrame: number | undefined
  let pointerOrigin: DOMRect | undefined
  let timer: number | undefined
  let composing = false
  let pointing = false

  function hide() {
    view.clearTimeout(timer)
    cue.hidden = true
  }

  function measure() {
    if (
      !motion.matches ||
      !doc.hasFocus() ||
      doc.visibilityState !== "visible" ||
      doc.activeElement !== article ||
      doc.documentElement.hasAttribute("data-docs-motion-reduced") ||
      doc.documentElement.dataset.docsPreset === "uisdk" ||
      composing
    )
      return
    const selection = doc.getSelection()
    const anchor = selection?.anchorNode
    if (
      !selection?.isCollapsed ||
      !selection.rangeCount ||
      !anchor ||
      anchor.nodeType !== 3 ||
      !article.contains(anchor) ||
      anchor.parentElement?.closest('[contenteditable="false"]')
    )
      return
    const rect = selection.getRangeAt(0).getBoundingClientRect()
    if (
      rect.height < 1 ||
      rect.width > 2 ||
      !article.contains(doc.elementFromPoint(rect.left, rect.top + rect.height / 2))
    )
      return
    return rect
  }

  function stopTravel() {
    view.cancelAnimationFrame(travelFrame ?? 0)
    travel?.cancel()
    travel = undefined
    trail.hidden = true
  }

  function follow(origin: CaretPosition | undefined) {
    // Rapid arrows retarget from the cue that is actually on screen. Starting
    // from the previous native caret would teleport the cue between keystrokes.
    if (origin && travel && !trail.hidden) {
      const drawn = trail.getBoundingClientRect()
      if (drawn.height > 0) origin = { x: drawn.x + trailInset, y: drawn.y, height: drawn.height }
    }
    stopTravel()
    if (!origin) return
    travelFrame = view.requestAnimationFrame(() => {
      const target = measure()
      if (!target || pointing) return
      const dx = origin.x - target.x
      const dy = origin.y - target.y
      const distance = Math.hypot(dx, dy)
      if (distance < 6 || distance > 260) return
      trail.style.left = `${target.left - trailInset}px`
      trail.style.top = `${target.top}px`
      trail.style.height = `${target.height}px`
      trail.hidden = false
      const animation = trail.animate(
        travelFrames.map(({ offset, distance }) => ({
          offset,
          transform: `translate(${dx * distance}px, ${dy * distance}px) scaleY(${
            1 + (origin.height / target.height - 1) * distance
          })`,
          opacity: 0.36 * (1 - offset),
        })),
        { duration: travelDuration },
      )
      travel = animation
      animation.onfinish = () => {
        if (travel !== animation) return
        travel = undefined
        trail.hidden = true
      }
    })
  }

  function idle() {
    hide()
    if (!motion.matches || pointing || composing || doc.activeElement !== article) return
    timer = view.setTimeout(() => {
      const rect = measure()
      if (!rect) return
      cue.style.left = `${rect.left}px`
      cue.style.top = `${rect.top}px`
      cue.style.height = `${rect.height}px`
      cue.hidden = false
    }, idleDelay)
  }

  article.addEventListener("focus", idle, { signal })
  function rest() {
    hide()
    stopTravel()
  }
  article.addEventListener("blur", rest, { signal })
  article.addEventListener(
    "keydown",
    (event) => {
      idle()
      if (navigation.test(event.key) && !event.shiftKey && !event.isComposing) follow(measure())
      else stopTravel()
    },
    { signal },
  )
  article.addEventListener(
    "beforeinput",
    () => {
      stopTravel()
      idle()
    },
    { signal },
  )
  article.addEventListener("input", idle, { signal })
  article.addEventListener(
    "compositionstart",
    () => {
      composing = true
      rest()
    },
    { signal },
  )
  article.addEventListener(
    "compositionend",
    () => {
      composing = false
      idle()
    },
    { signal },
  )
  doc.addEventListener("selectionchange", idle, { signal })
  doc.addEventListener(
    "pointerdown",
    (event) => {
      pointerOrigin =
        event.target instanceof Node && article.contains(event.target) ? measure() : undefined
      pointing = true
      rest()
    },
    { capture: true, signal },
  )
  function releasePointer(event: PointerEvent) {
    pointing = false
    if (event.type === "pointerup" && !event.shiftKey) follow(pointerOrigin)
    pointerOrigin = undefined
    idle()
  }
  function reposition() {
    stopTravel()
    idle()
  }
  win.addEventListener("pointerup", releasePointer, { capture: true, signal })
  win.addEventListener("pointercancel", releasePointer, { capture: true, signal })
  win.addEventListener("scroll", reposition, { capture: true, signal })
  win.addEventListener("resize", reposition, { signal })
  win.addEventListener(
    "blur",
    () => {
      pointing = false
      composing = false
      pointerOrigin = undefined
      rest()
    },
    { signal },
  )
  doc.addEventListener("visibilitychange", rest, { signal })
  doc.fonts?.addEventListener("loadingdone", reposition, { signal })
  motion.addEventListener("change", reposition, { signal })

  return () => {
    lifetime.abort()
    rest()
    cue.remove()
    trail.remove()
  }
}
