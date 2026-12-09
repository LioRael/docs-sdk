export function exampleSizeMotion(host: HTMLElement) {
  const frame = host.closest<HTMLElement>("[data-docs-example-frame]")
  const motion = matchMedia("(prefers-reduced-motion: reduce)")
  let pending = 0
  let size: Animation | undefined
  let reveal: Animation | undefined

  function clearSize() {
    size?.cancel()
    size = undefined
    frame?.removeAttribute("data-docs-example-resizing")
  }

  function stop() {
    cancelAnimationFrame(pending)
    pending = 0
    clearSize()
    reveal?.cancel()
    reveal = undefined
  }

  function onMotionChange() {
    if (motion.matches) stop()
  }

  function beforeChange(revealPanel = false) {
    if (!frame || motion.matches) return
    cancelAnimationFrame(pending)
    const previous = frame.getBoundingClientRect().height
    pending = requestAnimationFrame(() => {
      pending = 0
      // When interrupted, continue from the height currently on screen.
      const from = size ? frame.getBoundingClientRect().height : previous
      clearSize()
      if (!frame.isConnected || motion.matches) return
      const to = frame.getBoundingClientRect().height
      const easing =
        getComputedStyle(frame).getPropertyValue("--islands-ease-out").trim() || "ease-out"

      if (Math.abs(from - to) >= 1) {
        frame.setAttribute("data-docs-example-resizing", "")
        const animation = frame.animate([{ blockSize: `${from}px` }, { blockSize: `${to}px` }], {
          duration: to > from ? 210 : 190,
          easing,
          fill: "both",
        })
        size = animation
        animation.onfinish = () => {
          if (size === animation) clearSize()
        }
      }

      if (revealPanel) {
        reveal?.cancel()
        const pane = host.querySelector('.example-playground > [role="tabpanel"]:not([hidden])')
        reveal = pane?.animate(
          [
            { opacity: 0.48, transform: "translateY(3px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 200, easing },
        )
      }
    })
  }

  function onExampleClick(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest(".example-body")) beforeChange()
  }

  motion.addEventListener("change", onMotionChange)
  host.addEventListener("click", onExampleClick, true)

  return {
    beforeChange,
    dispose() {
      motion.removeEventListener("change", onMotionChange)
      host.removeEventListener("click", onExampleClick, true)
      stop()
    },
  }
}
