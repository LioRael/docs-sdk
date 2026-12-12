// A manual popover keeps the controls in the DevTools theme and outside
// contenteditable, even when the dock has a transformed scrolling ancestor.
export function selectionToolbar(article: HTMLElement, bar: HTMLElement) {
  const doc = article.ownerDocument
  const view = doc.defaultView!
  const lifetime = new AbortController()
  const { signal } = lifetime
  let frame = 0
  let dragging = false
  let composing = false
  let dismissed = false
  const shown = () => bar.matches(":popover-open")
  function hide() {
    if (shown()) bar.hidePopover()
  }
  function draw() {
    frame = 0
    const selection = doc.getSelection()
    if (
      dragging ||
      composing ||
      dismissed ||
      !selection?.rangeCount ||
      selection.isCollapsed ||
      (doc.activeElement !== article && !bar.contains(doc.activeElement)) ||
      !article.contains(selection.anchorNode) ||
      !article.contains(selection.focusNode) ||
      !bar.querySelector("button:not(:disabled)")
    )
      return hide()
    const range = selection.getRangeAt(0)
    const edge = range.cloneRange()
    edge.collapse(
      selection.focusNode === range.startContainer && selection.focusOffset === range.startOffset,
    )
    const rect = range.getBoundingClientRect()
    const focus = edge.getBoundingClientRect()
    const line = focus.height ? focus : rect
    const pane = article.closest("[data-docs-layout] > main")?.getBoundingClientRect()
    const top = Math.max(pane?.top ?? 0, 0)
    const bottom = Math.min(pane?.bottom ?? view.innerHeight, view.innerHeight)
    if (!rect.width || line.bottom < top || line.top > bottom) return hide()
    if (!shown()) bar.showPopover()
    const single = rect.height < line.height * 1.6
    const center = single ? (rect.left + rect.right) / 2 : line.x
    const x = Math.max(
      8,
      Math.min(view.innerWidth - 8 - bar.offsetWidth, center - bar.offsetWidth / 2),
    )
    const above = rect.top - bar.offsetHeight - 8
    const below = rect.bottom + 8
    const y =
      above >= top
        ? above
        : below + bar.offsetHeight <= bottom
          ? below
          : Math.max(
              top + 4,
              Math.min(bottom - bar.offsetHeight - 4, line.top - bar.offsetHeight - 8),
            )
    bar.style.left = Math.round(x) + "px"
    bar.style.top = Math.round(y) + "px"
  }
  function schedule() {
    if (!frame && !signal.aborted && typeof bar.showPopover === "function")
      frame = view.requestAnimationFrame(draw)
  }
  function reset() {
    dismissed = false
    schedule()
  }
  doc.addEventListener("selectionchange", reset, { signal })
  doc.addEventListener("focusin", schedule, { signal })
  article.addEventListener(
    "pointerdown",
    () => {
      dragging = true
      hide()
    },
    { signal },
  )
  for (const event of ["pointerup", "pointercancel"])
    view.addEventListener(
      event,
      () => {
        dragging = false
        schedule()
      },
      { signal },
    )
  article.addEventListener(
    "compositionstart",
    () => {
      composing = true
      hide()
    },
    { signal },
  )
  article.addEventListener(
    "compositionend",
    () => {
      composing = false
      reset()
    },
    { signal },
  )
  doc.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || event.isComposing || !shown()) return
      dismissed = true
      event.preventDefault()
      hide()
    },
    { signal },
  )
  view.addEventListener("scroll", schedule, { capture: true, passive: true, signal })
  view.addEventListener("resize", schedule, { signal })
  view.addEventListener("blur", hide, { signal })
  return {
    schedule,
    dispose() {
      lifetime.abort()
      view.cancelAnimationFrame(frame)
      hide()
    },
  }
}
