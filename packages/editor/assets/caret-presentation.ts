const idleDelay = 450

/** Paint an idle cue behind the native caret without replacing it or moving the Selection. */
export function mountIslandsCaret(article: HTMLElement) {
  const doc = article.ownerDocument
  const win = doc.defaultView
  if (!win || !doc.documentElement.hasAttribute("data-docs-islands-theme")) return
  const view = win
  const motion = win.matchMedia(
    "(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)",
  )
  const lifetime = new AbortController()
  const { signal } = lifetime
  const cue = doc.createElement("div")
  cue.className = "docs-dev-caret-cue"
  cue.setAttribute("aria-hidden", "true")
  cue.hidden = true
  doc.body.append(cue)
  let timer: number | undefined
  let composing = false
  let pointing = false

  function hide() {
    view.clearTimeout(timer)
    cue.hidden = true
  }

  function idle() {
    hide()
    if (!motion.matches || pointing || composing || doc.activeElement !== article) return
    timer = view.setTimeout(() => {
      if (
        !motion.matches ||
        !doc.hasFocus() ||
        doc.visibilityState !== "visible" ||
        doc.activeElement !== article ||
        doc.documentElement.hasAttribute("data-docs-motion-reduced") ||
        doc.documentElement.dataset.docsPreset === "uisdk"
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
      cue.style.left = `${rect.left}px`
      cue.style.top = `${rect.top}px`
      cue.style.height = `${rect.height}px`
      cue.hidden = false
    }, idleDelay)
  }

  article.addEventListener("focus", idle, { signal })
  article.addEventListener("blur", hide, { signal })
  article.addEventListener("keydown", idle, { signal })
  article.addEventListener("beforeinput", idle, { signal })
  article.addEventListener("input", idle, { signal })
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
      idle()
    },
    { signal },
  )
  doc.addEventListener("selectionchange", idle, { signal })
  doc.addEventListener(
    "pointerdown",
    () => {
      pointing = true
      hide()
    },
    { capture: true, signal },
  )
  function releasePointer() {
    pointing = false
    idle()
  }
  win.addEventListener("pointerup", releasePointer, { capture: true, signal })
  win.addEventListener("pointercancel", releasePointer, { capture: true, signal })
  win.addEventListener("scroll", idle, { capture: true, signal })
  win.addEventListener("resize", idle, { signal })
  win.addEventListener(
    "blur",
    () => {
      pointing = false
      composing = false
      hide()
    },
    { signal },
  )
  doc.addEventListener("visibilitychange", hide, { signal })
  doc.fonts?.addEventListener("loadingdone", idle, { signal })
  motion.addEventListener("change", idle, { signal })

  return () => {
    lifetime.abort()
    hide()
    cue.remove()
  }
}
