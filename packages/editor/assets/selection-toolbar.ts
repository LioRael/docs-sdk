// A manual popover keeps the controls in the DevTools theme and outside
// contenteditable, even when the dock has a transformed scrolling ancestor.
export function selectionToolbar(article: HTMLElement, bar: HTMLElement) {
  const doc = article.ownerDocument
  const view = doc.defaultView!
  const lifetime = new AbortController()
  const { signal } = lifetime
  let frame = 0
  let settle = 0
  let dragging = false
  let composing = false
  let dismissed = false
  let bookmark: { anchor: Node; start: number; focus: Node; end: number } | undefined
  const shown = () => bar.matches(":popover-open")
  function remember(selection: Selection | null) {
    if (selection?.anchorNode && selection.focusNode)
      bookmark = {
        anchor: selection.anchorNode,
        start: selection.anchorOffset,
        focus: selection.focusNode,
        end: selection.focusOffset,
      }
  }
  function hide() {
    if (shown()) bar.hidePopover()
  }
  function draw() {
    frame = 0
    if (shown() && bar.contains(doc.activeElement)) return
    const selection = doc.getSelection()
    if (
      dragging ||
      settle ||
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
    remember(selection)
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
    let x = Math.max(
      8,
      Math.min(view.innerWidth - 8 - bar.offsetWidth, center - bar.offsetWidth / 2),
    )
    const above = rect.top - bar.offsetHeight - 9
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
    // Leave a short preceding heading legible when the toolbar can fit
    // beside its text and still be within one button of the selection.
    const start = range.startContainer
    const prior = (start instanceof Element ? start : start.parentElement)?.closest(
      "p",
    )?.previousElementSibling
    if (single && y === above && prior?.matches("h1,h2,h3,h4,h5,h6")) {
      const title = doc.createRange()
      title.selectNodeContents(prior)
      const ink = title.getBoundingClientRect()
      const right = ink.right + 12
      if (
        ink.bottom > y &&
        ink.top < rect.top &&
        right > x &&
        right <= rect.right + bar.offsetHeight &&
        right + bar.offsetWidth < view.innerWidth - 8
      )
        x = right
    }
    bar.style.transformOrigin =
      Math.max(0, Math.round(center - x)) + "px " + (y < line.top ? "bottom" : "top")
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
  function changed() {
    if (bar.contains(doc.activeElement)) return
    const selection = doc.getSelection()
    if (
      dismissed &&
      selection?.anchorNode === bookmark?.anchor &&
      selection?.anchorOffset === bookmark?.start &&
      selection?.focusNode === bookmark?.focus &&
      selection?.focusOffset === bookmark?.end
    )
      return
    dismissed = false
    view.clearTimeout(settle)
    settle = 0
    // Let a keyboard selection come to rest. A toolbar already in use
    // stays in place as commands change the selected DOM.
    if (
      !dragging &&
      !composing &&
      selection &&
      !selection.isCollapsed &&
      article.contains(selection.focusNode) &&
      !shown()
    ) {
      settle = view.setTimeout(() => {
        settle = 0
        schedule()
      }, 160)
    }
    schedule()
  }
  doc.addEventListener("selectionchange", changed, { signal })
  doc.addEventListener("focusin", schedule, { signal })
  article.addEventListener(
    "pointerdown",
    () => {
      dismissed = false
      dragging = true
      hide()
    },
    { signal },
  )
  for (const event of ["pointerup", "pointercancel"])
    view.addEventListener(
      event,
      () => {
        if (!dragging) return
        dragging = false
        changed()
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
      if (event.isComposing || (!shown() && !settle)) return
      if (event.key === "F10" && event.altKey && doc.activeElement === article) {
        event.preventDefault()
        view.clearTimeout(settle)
        settle = 0
        schedule()
        view.requestAnimationFrame(() => {
          if (!signal.aborted && shown())
            bar.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true })
        })
        return
      }
      if (event.key !== "Escape") return
      if (bar.contains(doc.activeElement) && bookmark) {
        const { anchor, start, focus, end } = bookmark
        article.focus({ preventScroll: true })
        if (article.contains(anchor) && article.contains(focus))
          doc.getSelection()?.setBaseAndExtent(anchor, start, focus, end)
      }
      view.clearTimeout(settle)
      settle = 0
      // A format command can replace both text nodes before the next frame.
      // Ignore its queued selectionchange even when Escape wins that race.
      remember(doc.getSelection())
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
      view.clearTimeout(settle)
      hide()
    },
  }
}
