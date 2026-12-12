import { editingViewport } from "./editing-viewport.ts"
import { movingBox, selectionInk, selectionLines, textPoint, type Box } from "./selection-motion.ts"

// Use the browser's actual focus end, including a backwards selection. A
// just-created paragraph may contain only the browser's placeholder BR.
function caretBox(doc: Document, node: Node, offset: number): Box | undefined {
  const point = doc.createRange()
  point.setStart(node, offset)
  point.collapse(true)
  let rect = point.getBoundingClientRect()
  if (!rect.height && node instanceof Element) {
    const br = node.childNodes.item(offset)
    const stop = node.childNodes.item(offset - 1)
    if (stop instanceof HTMLElement && stop.hasAttribute("data-docs-editor-stop")) {
      const bounds = stop.getBoundingClientRect()
      if (bounds.height)
        return { x: bounds.left - 1, y: bounds.top, width: 2, height: bounds.height }
    }
    const edge = textPoint(node, offset)
    if (br instanceof HTMLBRElement) point.selectNode(br)
    else if (edge) {
      point.setStart(edge.node, edge.offset)
      point.collapse(true)
    }
    rect = point.getBoundingClientRect()
  }
  if (!rect.height || rect.width > 2) return
  return { x: rect.x - 1, y: rect.y, width: 2, height: rect.height }
}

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
  const caret = movingBox(cue, 105)
  const lines = selectionInk(highlight)
  const pulse = bar.animate(
    [{ opacity: 1, easing: "ease-in-out" }, { opacity: 0, easing: "ease-in-out" }, { opacity: 1 }],
    { delay: 450, duration: 1200, iterations: Infinity },
  )
  pulse.cancel()

  let frame: number | undefined
  let composing = false
  let dragging = false
  let snap = false
  let active = false
  let reveal = false

  function native() {
    if (frame !== undefined) view.cancelAnimationFrame(frame)
    frame = undefined
    viewport?.cancel()
    snap = active = reveal = false
    if (layer.hidden) return
    article.removeAttribute("data-docs-editor-ink")
    layer.hidden = true
    caret.reset()
    lines.clear()
    pulse.cancel()
  }

  function draw(now: number) {
    frame = undefined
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

    // Batch all geometry reads before touching either layer. If the caret is
    // clipped or ambiguous, leave the native selection entirely intact.
    const box = caretBox(doc, focus, selection.focusOffset)
    if (!box || !article.contains(doc.elementFromPoint(box.x + 1, box.y + box.height / 2)))
      return native()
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
    const immediate = dragging || snap
    const wake = active || layer.hidden
    snap = active = false

    plane.style.transform = "translateY(" + -top + "px)"
    layer.style.clipPath = clip
      ? "inset(" +
        (clip.top + scroll - top) +
        "px " +
        (view.innerWidth - clip.right) +
        "px " +
        (view.innerHeight - clip.bottom + top - scroll) +
        "px " +
        clip.left +
        "px)"
      : ""
    if (rows) lines.paint(rows, immediate)
    else lines.clear()
    caret.place(box, immediate)
    if (rows || dragging) pulse.cancel()
    else if (wake || pulse.playState === "idle") {
      pulse.currentTime = 0
      pulse.play()
    }
    layer.hidden = false
    const mode = rows ? "selection" : "caret"
    if (article.getAttribute("data-docs-editor-ink") !== mode)
      article.setAttribute("data-docs-editor-ink", mode)
    if (viewport?.moving()) schedule()
  }

  function schedule() {
    if (frame === undefined && !composing && motion.matches && doc.activeElement === article)
      frame = view.requestAnimationFrame(draw)
  }
  function activity() {
    active = true
    schedule()
  }
  function reposition() {
    snap = true
    schedule()
  }
  function interrupted() {
    dragging = false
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
  article.addEventListener(
    "beforeinput",
    (event) => {
      // Typing a matching closer can advance the native selection without
      // changing the text or emitting an input event.
      if (event.defaultPrevented && event.inputType === "insertText") reposition()
    },
    { signal },
  )
  article.addEventListener(
    "input",
    () => {
      // A text mutation has already moved the native insertion point. Paint
      // its new position on the same frame, even mid-glide from a previous click.
      snap = true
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
    () => {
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
      if (event.buttons & 1 && doc.activeElement === article) {
        dragging = true
        reposition()
      }
    },
    { signal, passive: true },
  )
  function release() {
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
      if (event.target === pane) schedule()
      else reposition()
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
      draw(view.performance.now())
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
    reposition() {
      // Reflow can continue after a pointer gesture has stopped following.
      if (viewport?.following()) reveal = true
      reposition()
    },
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
