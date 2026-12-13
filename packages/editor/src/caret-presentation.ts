import { editingViewport } from "./editing-viewport.ts"
import { caretBox, movingCaret, selectionInk, selectionLines } from "./selection-motion.ts"

/** Presentation only. Native selection, undo, IME and text layout all belong to the article. */
export function mountIslandsCaret(article: HTMLElement, onTypewriter: (enabled?: boolean) => void) {
  const doc = article.ownerDocument
  const win = doc.defaultView
  const root = doc.documentElement
  if (!win || !root.hasAttribute("data-docs-islands-theme") || !article.animate) return
  const view = win
  const motion = view.matchMedia(
    "(prefers-reduced-motion: no-preference) and (forced-colors: none) and (hover: hover) and (pointer: fine)",
  )
  const lifetime = new AbortController()
  const { signal } = lifetime
  const layer = doc.createElement("div")
  layer.className = "docs-dev-edit-ink"
  layer.setAttribute("aria-hidden", "true")
  layer.hidden = true
  const highlight = doc.createElement("div")
  highlight.className = "docs-dev-selection"
  const cue = doc.createElement("div")
  cue.className = "docs-dev-caret-cue"
  const bar = doc.createElement("div")
  cue.append(bar)
  const plane = doc.createElement("div")
  plane.append(highlight, cue)
  layer.append(plane)
  const pane = article.closest<HTMLElement>("[data-docs-layout] > main")
  const viewport = pane && editingViewport(pane, signal)
  const supported = () =>
    motion.matches &&
    !root.hasAttribute("data-docs-motion-reduced") &&
    root.dataset.docsPreset !== "uisdk"
  doc.body.append(layer)
  const caret = movingCaret(cue, 105)
  const lines = selectionInk(highlight)
  const pulse = bar.animate(
    [{ opacity: 1, easing: "ease-in-out" }, { opacity: 0, easing: "ease-in-out" }, { opacity: 1 }],
    { delay: 450, duration: 1200, iterations: Infinity },
  )
  pulse.cancel()

  let frame: number | undefined
  let changedAt: number | undefined
  let composing = false
  let dragging = false
  let pressed: { id: number; x: number; y: number } | undefined
  let snap = false
  let layoutChanged = false
  let drawnFocus: Node | undefined
  let drawnOffset = 0
  let active = false
  let reveal = false

  function native() {
    if (frame !== undefined) view.cancelAnimationFrame(frame)
    frame = undefined
    changedAt = undefined
    viewport?.cancel()
    snap = layoutChanged = active = reveal = false
    drawnFocus = undefined
    if (layer.hidden) return
    article.removeAttribute("data-docs-editor-ink")
    layer.hidden = true
    caret.reset()
    lines.clear()
    pulse.cancel()
  }

  function draw(now: number) {
    frame = undefined
    // While only the caret is moving, use its last measured target and paint
    // a transform. Selection and viewport work still share this frame clock.
    const geometryChangedAt = changedAt
    if (geometryChangedAt === undefined && !viewport?.moving()) {
      caret.step(now)
      if (caret.moving()) requestFrame()
      return
    }
    changedAt = undefined
    const selection = doc.getSelection()
    const focus = selection?.focusNode
    const parent = focus instanceof Element ? focus : focus?.parentElement
    if (
      !supported() ||
      composing ||
      !doc.hasFocus() ||
      doc.hidden ||
      doc.activeElement !== article ||
      !selection ||
      selection.rangeCount !== 1 ||
      !focus ||
      !parent ||
      !article.contains(focus) ||
      !article.contains(selection.anchorNode) ||
      parent.closest('[contenteditable="false"]')
    )
      return native()

    // Keep one coordinate system as the line passes through a scroll edge.
    // Clip the paint rather than switching to the native caret mid-scroll.
    const box = caretBox(doc, focus, selection.focusOffset)
    if (!box) return native()
    const paneBounds = pane?.getBoundingClientRect()
    const center = box.y + box.height / 2
    if (
      (!paneBounds || (center > paneBounds.top && center < paneBounds.bottom)) &&
      !article.contains(doc.elementFromPoint(box.x + 1, center))
    ) {
      const code = parent.closest("pre")?.getBoundingClientRect()
      if (!code || (box.x >= code.left && box.x < code.right)) return native()
    }
    const range = selection.getRangeAt(0)
    const rows = range.collapsed ? undefined : selectionLines(range)
    if (!range.collapsed && !rows) return native()
    const pre = parent.closest("pre")
    const clip = pre?.getBoundingClientRect()
    const scroll = viewport?.position() ?? 0
    // Read in the old coordinate system. Advance the pane and its overlaid
    // ink together, without waiting for the next scroll event.
    const top = viewport?.follow(box, scroll, reveal && !dragging, now) ?? scroll
    reveal = false
    // Spring targets stay in document coordinates while the pane moves.
    box.y += scroll
    if (rows) for (const row of rows) row.y += scroll
    const sameFocus = focus === drawnFocus && selection.focusOffset === drawnOffset
    // Follow reflow at rest. While the focus is moving, retarget the running
    // spring so a heading resize cannot cut off a simultaneous caret glide.
    const followLayout = layoutChanged && sameFocus && !caret.moving()
    const immediate = dragging || snap
    const wake = active || layer.hidden
    drawnFocus = focus
    drawnOffset = selection.focusOffset
    snap = layoutChanged = active = false

    plane.style.transform = "translateY(" + -top + "px)"
    const shift = scroll - top
    const upper = Math.max(0, paneBounds?.top ?? 0, clip ? clip.top + shift : 0)
    const lower = Math.min(
      view.innerHeight,
      paneBounds?.bottom ?? view.innerHeight,
      clip ? clip.bottom + shift : view.innerHeight,
    )
    const left = Math.max(0, paneBounds?.left ?? 0, clip?.left ?? 0)
    const right = Math.min(
      view.innerWidth,
      paneBounds?.right ?? view.innerWidth,
      clip?.right ?? view.innerWidth,
    )
    layer.style.clipPath = `inset(${upper}px ${view.innerWidth - right}px ${view.innerHeight - lower}px ${left}px)`
    if (rows) lines.paint(rows, immediate || followLayout)
    else lines.clear()
    caret.place(box, immediate || followLayout, now, geometryChangedAt ?? now)
    if (rows || dragging) pulse.cancel()
    else if (wake || pulse.playState === "idle") {
      pulse.currentTime = 0
      pulse.play()
    }
    layer.hidden = false
    const mode = rows ? "selection" : "caret"
    if (article.getAttribute("data-docs-editor-ink") !== mode)
      article.setAttribute("data-docs-editor-ink", mode)
    if (viewport?.moving() || caret.moving()) requestFrame()
  }

  function requestFrame() {
    if (frame === undefined && !composing && supported() && doc.activeElement === article)
      frame = view.requestAnimationFrame(draw)
  }
  function schedule() {
    changedAt ??= view.performance.now()
    requestFrame()
  }
  function activity() {
    active = true
    schedule()
  }
  function reposition() {
    snap = true
    schedule()
  }
  function followLayout() {
    if (viewport?.following()) reveal = true
    layoutChanged = true
    schedule()
  }
  function interrupted() {
    dragging = false
    pressed = undefined
    native()
  }
  function preference() {
    if (viewport?.typewriter() && !supported()) viewport.setTypewriter(false)
    onTypewriter(supported() ? viewport?.typewriter() : undefined)
    native()
    schedule()
  }
  article.addEventListener("focus", activity, { signal })
  article.addEventListener("blur", interrupted, { signal })
  article.addEventListener("docs:editor-layout-change", followLayout, { signal })
  article.addEventListener(
    "beforeinput",
    (event) => {
      // Typing a matching closer can advance the native selection without
      // changing the text or emitting an input event.
      if (event.defaultPrevented && event.inputType === "insertText") {
        reveal = !composing
        activity()
      }
    },
    { signal },
  )
  article.addEventListener(
    "input",
    () => {
      reveal = !composing
      activity()
    },
    { signal },
  )
  article.addEventListener(
    "keydown",
    (event) => {
      if (
        !event.isComposing &&
        (event.key.startsWith("Arrow") || event.key === "Home" || event.key === "End")
      )
        reveal = true
      activity()
    },
    { signal },
  )
  article.addEventListener(
    "pointerdown",
    (event) => {
      if (event.isPrimary && event.button === 0)
        pressed = { id: event.pointerId, x: event.clientX, y: event.clientY }
      reveal = false
      activity()
    },
    { signal },
  )
  article.addEventListener(
    "compositionstart",
    () => {
      composing = true
      native()
    },
    { signal },
  )
  article.addEventListener(
    "compositionend",
    () => {
      composing = false
      snap = true
      reveal = true
      activity()
    },
    { signal },
  )
  doc.addEventListener("selectionchange", activity, { signal })
  doc.addEventListener(
    "pointermove",
    (event) => {
      if (pressed?.id !== event.pointerId || !(event.buttons & 1) || doc.activeElement !== article)
        return
      dragging ||= Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) >= 4
      if (dragging) reposition()
    },
    { signal, passive: true },
  )
  function release(event: PointerEvent) {
    if (pressed?.id !== event.pointerId) return
    pressed = undefined
    if (dragging) {
      dragging = false
      reposition()
    }
  }
  view.addEventListener("pointerup", release, { signal, capture: true })
  view.addEventListener("pointercancel", release, { signal, capture: true })
  view.addEventListener(
    "scroll",
    (event) => {
      if (event.target === pane && viewport) {
        plane.style.transform = `translateY(${-viewport.position()}px)`
        schedule()
      } else reposition()
    },
    { signal, capture: true, passive: true },
  )
  view.addEventListener(
    "resize",
    () => {
      if (!viewport?.typewriter()) return reposition()
      viewport.resize()
      reveal = snap = true
      // A resize can clamp scrollTop before the next animation frame.
      // Rebase the fixed layer in this same rendering update.
      if (frame !== undefined) view.cancelAnimationFrame(frame)
      changedAt = view.performance.now()
      draw(changedAt)
    },
    { signal, passive: true },
  )
  view.addEventListener("blur", interrupted, { signal })
  view.addEventListener("focus", activity, { signal })
  doc.addEventListener("visibilitychange", preference, { signal })
  doc.fonts?.addEventListener("loadingdone", reposition, { signal })
  motion.addEventListener("change", preference, { signal })
  const observer = new MutationObserver(preference)
  observer.observe(root, {
    attributes: true,
    attributeFilter: ["data-docs-motion-reduced", "data-docs-preset"],
  })
  preference()

  return {
    reposition: followLayout,
    toggleTypewriter() {
      if (!viewport || !supported() || composing) return
      if (doc.activeElement !== article && article.contains(doc.getSelection()?.focusNode ?? null))
        article.focus({ preventScroll: true })
      const enabled = !viewport.typewriter()
      viewport.setTypewriter(enabled)
      onTypewriter(enabled)
      reveal = enabled
      if (doc.activeElement !== article) viewport.cancel()
      reposition()
    },
    dispose() {
      lifetime.abort()
      observer.disconnect()
      native()
      layer.remove()
    },
  }
}
