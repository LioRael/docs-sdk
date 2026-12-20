export function createSelectWidthTransition() {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)")
  let frame = 0
  const pending = new Map<HTMLElement, number>()
  const active = new Map<HTMLElement, Animation>()

  function stop() {
    cancelAnimationFrame(frame)
    for (const element of pending.keys()) {
      element.style.removeProperty("inline-size")
      delete element.dataset.selectResizing
    }
    pending.clear()
    for (const [element, motion] of active) {
      motion.cancel()
      delete element.dataset.selectResizing
    }
    active.clear()
  }

  function motionChanged() {
    if (reducedMotion.matches) stop()
  }

  reducedMotion.addEventListener("change", motionChanged)
  return {
    change(elements: Iterable<HTMLElement>, update: () => void) {
      const widths = Array.from(
        elements,
        (element) => [element, element.getBoundingClientRect().width] as const,
      )
      stop()
      update()
      if (reducedMotion.matches || document.documentElement.hasAttribute("data-docs-ui-motion-off"))
        return

      for (const [element, start] of widths) {
        if (!element.isConnected || !element.getClientRects().length) continue
        pending.set(element, start)
        element.style.inlineSize = `${start}px`
        element.dataset.selectResizing = ""
      }
      if (!pending.size) return

      frame = requestAnimationFrame(() => {
        for (const element of pending.keys()) element.style.removeProperty("inline-size")
        const targets = Array.from(
          pending,
          ([element, start]) => [element, start, element.getBoundingClientRect().width] as const,
        )
        pending.clear()
        for (const [element, start, end] of targets) {
          if (Math.abs(end - start) < 0.5) {
            delete element.dataset.selectResizing
            continue
          }
          const motion = element.animate(
            [
              { inlineSize: `${start}px`, overflow: "clip" },
              { inlineSize: `${end}px`, overflow: "clip" },
            ],
            { duration: 190, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
          )
          active.set(element, motion)
          motion.onfinish = () => {
            if (active.get(element) !== motion) return
            active.delete(element)
            delete element.dataset.selectResizing
          }
        }
      })
    },
    dispose() {
      stop()
      reducedMotion.removeEventListener("change", motionChanged)
    },
  }
}
